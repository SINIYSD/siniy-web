-- Install in Neon. Import is additive; updates nonempty contact fields, does not overwrite existing invoices.
begin;
create or replace function crm.import_alegra(p_rows jsonb,p_actor uuid) returns jsonb language plpgsql set search_path='' as $$
declare r jsonb; v_client uuid; v_account uuid; v_total bigint; v_balance bigint; v_clients integer:=0; v_updated integer:=0; v_accounts integer:=0; v_skipped integer:=0; v_contact text; v_invoice text;
begin
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'invalid_import'; end if;
 lock table crm.clients,crm.accounts,crm.payments,crm.archived_accounts in share row exclusive mode;
 for r in select value from jsonb_array_elements(p_rows) loop
   v_contact:=nullif(trim(r->>'alegra_id'),''); v_invoice:=nullif(trim(r->>'invoice_id'),'');
   if v_contact is null or length(v_contact)>100 or nullif(trim(r->>'name'),'') is null then raise exception 'invalid_import'; end if;
   v_client:=null;
   insert into crm.clients(alegra_id,name,phone,email) values(v_contact,left(trim(r->>'name'),200),left(coalesce(r->>'phone',''),80),left(coalesce(r->>'email',''),200)) on conflict(alegra_id) do nothing returning id into v_client;
   if v_client is null then
     select id into v_client from crm.clients where alegra_id=v_contact;
     update crm.clients set name=left(trim(r->>'name'),200),phone=coalesce(nullif(left(trim(r->>'phone'),80),''),phone),email=coalesce(nullif(left(trim(r->>'email'),200),''),email)
     where id=v_client and (name is distinct from left(trim(r->>'name'),200) or phone is distinct from coalesce(nullif(left(trim(r->>'phone'),80),''),phone) or email is distinct from coalesce(nullif(left(trim(r->>'email'),200),''),email));
     if found then v_updated:=v_updated+1; end if;
   else v_clients:=v_clients+1; end if;
   if v_invoice is null then continue; end if;
   if length(v_invoice)>100 or coalesce(r->>'status','') not in ('open','closed') then raise exception 'invalid_import'; end if;
   if exists(select 1 from crm.accounts where invoice_id=v_invoice) or exists(select 1 from crm.archived_accounts where invoice_id=v_invoice) then v_skipped:=v_skipped+1; continue; end if;
   v_total:=(r->>'total_cents')::bigint; v_balance:=(r->>'balance_cents')::bigint;
   if v_total is null or v_balance is null or v_total<0 or v_total>999999999999 or v_balance<0 or v_balance>v_total then raise exception 'invalid_import'; end if;
   insert into crm.accounts(client_id,invoice_id,invoice_number,description,total_cents) values(v_client,v_invoice,left(coalesce(nullif(r->>'invoice_number',''),v_invoice),100),left('Factura Alegra '||coalesce(nullif(r->>'invoice_number',''),v_invoice)||' · '||coalesce(nullif(r->>'description',''),'Cuenta importada'),4000),v_total) returning id into v_account;
   if v_total>v_balance then
     insert into crm.payments(account_id,amount_cents,method,reference,paid_on,created_by)
     values(v_account,v_total-v_balance,'alegra','Saldo inicial informado por Alegra; aplicaciones previas, no recaudo confirmado',coalesce(nullif(r->>'as_of','')::date,current_date),p_actor);
   end if;
   v_accounts:=v_accounts+1;
 end loop;
 return jsonb_build_object('clients_created',v_clients,'clients_updated',v_updated,'accounts_created',v_accounts,'invoices_skipped',v_skipped);
end; $$;
commit;