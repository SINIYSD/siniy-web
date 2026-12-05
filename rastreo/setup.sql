-- Execute once in a new SINIY Supabase project. Create admin in Auth > Users,
-- then insert their UUID into public.tracking_admins via SQL Editor.
begin;
create table public.tracking_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.tracking_admins enable row level security;
revoke all on public.tracking_admins from anon, authenticated;
create function public.is_tracking_admin() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.tracking_admins where user_id=auth.uid()); $$;
revoke all on function public.is_tracking_admin() from public;
grant execute on function public.is_tracking_admin() to authenticated;
create sequence public.tracking_order_no;
create table public.tracking_orders (
 id uuid primary key default gen_random_uuid(),
 order_no text unique not null default ('SN-'||to_char(now(),'YYYY')||'-'||lpad(nextval('public.tracking_order_no')::text,6,'0')),
 token uuid unique not null default gen_random_uuid(),
 customer text not null check (length(customer) between 1 and 200),
 contact text not null default '',
 products text not null check(length(products) between 1 and 4000),
 status text not null default 'received' check(status in ('received','design','approval','production','quality','ready','delivered','paused','cancelled')),
 total numeric(12,2) not null default 0 check(total>=0),
 paid numeric(12,2) not null default 0 check(paid>=0 and paid<=total),
 delivery date,
 public_note text not null default '',
 internal_note text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.tracking_history (
 id bigint generated always as identity primary key,
 order_id uuid not null references public.tracking_orders(id) on delete cascade,
 status text not null,
 created_at timestamptz not null default now()
);
create index tracking_history_order on public.tracking_history(order_id,created_at);
alter table public.tracking_orders enable row level security;
alter table public.tracking_history enable row level security;
revoke all on public.tracking_orders,public.tracking_history from anon,authenticated;
grant select,insert,update on public.tracking_orders to authenticated;
grant select on public.tracking_history to authenticated;
grant usage on sequence public.tracking_order_no to authenticated;
create policy admin_orders_read on public.tracking_orders for select to authenticated using(public.is_tracking_admin());
create policy admin_orders_insert on public.tracking_orders for insert to authenticated with check(public.is_tracking_admin());
create policy admin_orders_update on public.tracking_orders for update to authenticated using(public.is_tracking_admin()) with check(public.is_tracking_admin());
create policy admin_history_read on public.tracking_history for select to authenticated using(public.is_tracking_admin());
create function public.tracking_before_update() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); new.id=old.id; new.order_no=old.order_no; new.token=old.token; new.created_at=old.created_at; return new; end; $$;
create trigger tracking_before_update before update on public.tracking_orders for each row execute function public.tracking_before_update();
create function public.tracking_log() returns trigger language plpgsql security definer set search_path='' as $$ begin if TG_OP='INSERT' then insert into public.tracking_history(order_id,status) values(new.id,new.status); elsif old.status is distinct from new.status then insert into public.tracking_history(order_id,status) values(new.id,new.status); end if; return new; end; $$;
create trigger tracking_log after insert or update on public.tracking_orders for each row execute function public.tracking_log();
create function public.track_order(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('order_no',o.order_no,'products',o.products,'status',o.status,'delivery',o.delivery,'public_note',o.public_note,'created_at',o.created_at,'updated_at',o.updated_at,'history',coalesce((select jsonb_agg(jsonb_build_object('status',h.status,'created_at',h.created_at) order by h.created_at,h.id) from public.tracking_history h where h.order_id=o.id),'[]'::jsonb)) from public.tracking_orders o where o.token=p_token;
$$;
revoke all on function public.track_order(uuid) from public;
grant execute on function public.track_order(uuid) to anon,authenticated;
commit;
