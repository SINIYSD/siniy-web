begin;
create or replace function public.tracking_storage_usage() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_tracking_admin() then raise exception 'forbidden'; end if;
 return jsonb_build_object('database_bytes',pg_database_size(current_database()),'storage_bytes',coalesce((select sum(case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::numeric else 0 end) from storage.objects),0));
end; $$;
revoke all on function public.tracking_storage_usage() from public,anon;
grant execute on function public.tracking_storage_usage() to authenticated;
commit;