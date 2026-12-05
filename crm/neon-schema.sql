-- Run in a new Neon database using the SQL Editor.
begin;
create schema if not exists crm;
create table crm.clients (
 id uuid primary key default gen_random_uuid(),
 alegra_id text unique,
 name text not null check(length(name) between 1 and 200),
 phone text not null default '',
 email text not null default '',
 created_at timestamptz not null default now()
);
create table crm.accounts (
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references crm.clients(id),
 invoice_id text unique,
 invoice_number text,
 order_id uuid unique,
 description text not null check(length(description) between 1 and 4000),
 total_cents bigint not null check(total_cents between 0 and 999999999999),
 created_at timestamptz not null default now()
);
create index accounts_client_idx on crm.accounts(client_id);
create table crm.payments (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references crm.accounts(id) on delete cascade,
 amount_cents bigint not null check(amount_cents between 1 and 999999999999),
 method text not null check(method in ('cash','transfer','card','other','alegra')),
 reference text not null default '',
 paid_on date not null,
 created_at timestamptz not null default now(),
 created_by uuid not null
);
create index payments_account_idx on crm.payments(account_id);
create table crm.archived_accounts (
 account_id uuid primary key,
 invoice_id text unique,
 order_id uuid,
 backup_digest text not null,
 archived_at timestamptz not null default now(),
 archived_by uuid not null
);
create view crm.account_balances as
 select a.*,coalesce(sum(p.amount_cents),0)::bigint as paid_cents,
 (a.total_cents-coalesce(sum(p.amount_cents),0))::bigint as balance_cents
 from crm.accounts a left join crm.payments p on p.account_id=a.id group by a.id;
create function crm.add_payment(p_id uuid,p_account uuid,p_amount bigint,p_method text,p_reference text,p_date date,p_actor uuid)
 returns uuid language plpgsql set search_path='' as $$
 declare v_total bigint; v_paid bigint;
 begin
 select a.total_cents into v_total from crm.accounts a where a.id=p_account for update;
 if not found then raise exception 'account_not_found'; end if;
 if exists(select 1 from crm.payments p where p.id=p_id and p.account_id=p_account and p.amount_cents=p_amount and p.method=p_method and p.reference=p_reference and p.paid_on=p_date and p.created_by=p_actor) then return p_id; end if;
 select coalesce(sum(amount_cents),0) into v_paid from crm.payments where account_id=p_account;
 if p_amount<=0 or p_amount>v_total-v_paid then raise exception 'invalid_payment_amount'; end if;
 insert into crm.payments(id,account_id,amount_cents,method,reference,paid_on,created_by) values(p_id,p_account,p_amount,p_method,p_reference,p_date,p_actor);
 return p_id;
 end; $$;
create function crm.snapshot() returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('clients',coalesce((select jsonb_agg(to_jsonb(c) order by c.id) from crm.clients c),'[]'::jsonb),
 'accounts',coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from crm.accounts a),'[]'::jsonb),
 'payments',coalesce((select jsonb_agg(to_jsonb(p) order by p.id) from crm.payments p),'[]'::jsonb),
 'archive_log',coalesce((select jsonb_agg(to_jsonb(x) order by x.account_id) from crm.archived_accounts x),'[]'::jsonb));
$$;
create table crm.archive_tickets (
 token uuid primary key default gen_random_uuid(),
 account_id uuid not null,
 actor uuid not null,
 digest text not null,
 expires_at timestamptz not null default now()+interval '15 minutes'
);
create function crm.archive_account(p_id uuid,p_token uuid,p_actor uuid) returns boolean language plpgsql set search_path='' as $$
 declare v_account crm.accounts%rowtype; v_paid bigint; p_digest text;
 begin
 lock table crm.clients,crm.accounts,crm.payments,crm.archived_accounts in share row exclusive mode;
 select digest into p_digest from crm.archive_tickets where token=p_token and account_id=p_id and actor=p_actor and expires_at>now() for update;
 if not found then raise exception 'backup_required'; end if;
 if md5(crm.snapshot()::text)<>p_digest then raise exception 'backup_outdated'; end if;
 select * into v_account from crm.accounts where id=p_id;
 if not found then raise exception 'account_not_found'; end if;
 select coalesce(sum(amount_cents),0) into v_paid from crm.payments where account_id=p_id;
 if v_paid<>v_account.total_cents then raise exception 'unsettled_account'; end if;
 insert into crm.archived_accounts(account_id,invoice_id,order_id,backup_digest,archived_by) values(p_id,v_account.invoice_id,v_account.order_id,p_digest,p_actor);
 delete from crm.accounts where id=p_id;
 delete from crm.archive_tickets where token=p_token;
 return true;
 end; $$;
commit;
