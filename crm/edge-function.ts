import { neon } from "npm:@neondatabase/serverless@1.0.2";
import { zipSync, strToU8 } from "npm:fflate@0.8.2";
const origins=new Set(["https://siniy.pro","https://www.siniy.pro"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const okId=(x:unknown)=>typeof x==="string"&&uuid.test(x);
const clean=(x:unknown,n=200)=>String(x??"").trim().slice(0,n);
const cents=(x:unknown)=>{const v=Number(x);if(!Number.isSafeInteger(v)||v<0||v>999999999999)throw Error("invalid_amount");return v};
const xml=(x:unknown)=>String(x??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function xlsx(snapshot: Record<string,Record<string,unknown>[]>,digest:string){
 const sheets=[["Clientes","clients",["id","alegra_id","name","phone","email","created_at"]],["Cuentas","accounts",["id","client_id","invoice_id","invoice_number","order_id","description","total_cents","created_at"]],["Abonos","payments",["id","account_id","amount_cents","method","reference","paid_on","created_at","created_by"]],["Archivo","archive_log",["account_id","invoice_id","order_id","backup_digest","archived_at","archived_by"]]];
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 const files:Record<string,Uint8Array>={};
 const put=(p:string,s:string)=>files[p]=strToU8('<?xml version="1.0" encoding="UTF-8"?>'+s);
 put("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+[0,1,2,3,4].map(i=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>');
 put("_rels/.rels",'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 put("xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+[...sheets.map(s=>s[0]),"Control"].map((s,i)=>'<sheet name="'+s+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>');
 put("xl/_rels/workbook.xml.rels",'<Relationships xmlns="'+pkg+'">'+[0,1,2,3,4].map(i=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'</Relationships>');
 const row=(vals:unknown[],i:number)=>'<row r="'+i+'">'+vals.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+i+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join("")+'</row>';
 sheets.forEach((s,i)=>{const keys=s[2] as string[];const data=snapshot[String(s[1])]||[];put('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+ns+'"><sheetData>'+row(keys,1)+data.map((r,j)=>row(keys.map(k=>r[k]),j+2)).join("")+'</sheetData></worksheet>')});
 put("xl/worksheets/sheet5.xml",'<worksheet xmlns="'+ns+'"><sheetData>'+row(["Respaldo completo CRM SINIY",new Date().toISOString()],1)+row(["Huella de respaldo",digest],2)+row(["Moneda","COP; valores en centavos"],3)+'</sheetData></worksheet>');
 return zipSync(files,{level:3});
}
async function alegra(path:string){
 const email=Deno.env.get("ALEGRA_EMAIL"),token=Deno.env.get("ALEGRA_TOKEN");if(!email||!token)throw Error("alegra_not_configured");
 const r=await fetch("https://api.alegra.com/api/v1/"+path,{headers:{Authorization:"Basic "+btoa(email+":"+token),Accept:"application/json"}});
 if(!r.ok)throw Error("alegra_unavailable");return await r.json();
}
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"", headers:Record<string,string>={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://siniy.pro","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Expose-Headers":"X-Archive-Ticket, Content-Disposition","Cache-Control":"no-store","Vary":"Origin"};
 const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...headers,"Content-Type":"application/json"}});
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return json({error:"method_not_allowed"},405);
 if(origin&&!origins.has(origin))return json({error:"origin_not_allowed"},403);
 try{
 const bearer=req.headers.get("authorization")||"";if(!bearer.startsWith("Bearer "))return json({error:"unauthorized"},401);
 const base=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_ANON_KEY");
 if(!base||!key)return json({error:"server_configuration"},503);
 const authHeaders={Authorization:bearer,apikey:key,"Content-Type":"application/json"};
 const userReq=await fetch(base+"/auth/v1/user",{headers:authHeaders});if(!userReq.ok)return json({error:"unauthorized"},401);const user=await userReq.json();
 const admin=await fetch(base+"/rest/v1/rpc/is_tracking_admin",{method:"POST",headers:authHeaders,body:"{}"});if(!admin.ok||await admin.json()!==true)return json({error:"forbidden"},403);
 const raw=Deno.env.get("NEON_DATABASE_URL")||"";const url=raw.match(/postgres(?:ql)?:\/\/[^\s'"]+/)?.[0];if(!url)return json({error:"neon_not_configured"},503);
 const sql=neon(url);
 const b=await req.json();const action=clean(b.action,40);
 if(action==="health"){const [r]=await sql`select current_database() as database,pg_database_size(current_database())::text as bytes`;return json({ok:true,...r,alegra_configured:!!Deno.env.get("ALEGRA_TOKEN")});}
 if(action==="clients"){const q=clean(b.query,100);const rows=await sql`select * from crm.clients where name ilike ${"%"+q+"%"} order by name limit 50`;return json(rows);}
 if(action==="create_client"){const name=clean(b.name);if(!name)throw Error("name_required");const [r]=await sql`insert into crm.clients(name,phone,email) values(${name},${clean(b.phone,80)},${clean(b.email)}) returning *`;return json(r);}
 if(action==="accounts"){if(!okId(b.client_id))throw Error("invalid_id");return json(await sql`select * from crm.account_balances where client_id=${b.client_id}::uuid order by created_at desc limit 100`);}
 if(action==="create_account"){if(!okId(b.client_id))throw Error("invalid_id");const desc=clean(b.description,4000);if(!desc)throw Error("description_required");const [r]=await sql`insert into crm.accounts(client_id,description,total_cents) values(${b.client_id}::uuid,${desc},${cents(b.total_cents)}) returning *`;return json(r);}
 if(action==="payments"){if(!okId(b.account_id))throw Error("invalid_id");return json(await sql`select * from crm.payments where account_id=${b.account_id}::uuid order by paid_on desc,created_at desc limit 200`);}
 if(action==="add_payment"){if(!okId(b.account_id)||!okId(b.payment_id)||!["cash","transfer","card","other"].includes(b.method)||!/^\d{4}-\d{2}-\d{2}$/.test(b.paid_on))throw Error("invalid_payment");const [r]=await sql`select crm.add_payment(${b.payment_id}::uuid,${b.account_id}::uuid,${cents(b.amount_cents)},${b.method},${clean(b.reference,200)},${b.paid_on}::date,${user.id}::uuid) as id`;return json(r);}
 if(action==="backup"){if(!okId(b.account_id))throw Error("invalid_id");const [a]=await sql`select balance_cents from crm.account_balances where id=${b.account_id}::uuid`;if(!a||Number(a.balance_cents)!==0)throw Error("unsettled_account");
 const [n]=await sql`select (select count(*) from crm.clients)+(select count(*) from crm.accounts)+(select count(*) from crm.payments)+(select count(*) from crm.archived_accounts) as count`;if(Number(n.count)>20000)throw Error("backup_too_large");
 const [r]=await sql`select s as snapshot,md5(s::text) as digest from (select crm.snapshot() as s) x`;const bytes=xlsx(r.snapshot,r.digest);if(bytes.length<100)throw Error("backup_failed");
 const [ticket]=await sql`insert into crm.archive_tickets(account_id,actor,digest) values(${b.account_id}::uuid,${user.id}::uuid,${r.digest}) returning token`;
 return new Response(bytes,{headers:{...headers,"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":"attachment; filename=SINIY-CRM-respaldo.xlsx","X-Archive-Ticket":ticket.token}});}
 if(action==="archive"){if(!okId(b.account_id)||!okId(b.ticket)||b.confirmation!=="ARCHIVAR")throw Error("confirmation_required");const [r]=await sql`select crm.archive_account(${b.account_id}::uuid,${b.ticket}::uuid,${user.id}::uuid) as archived`;return json(r);}
 if(action==="import_alegra"){
 const rows=b.rows;if(!Array.isArray(rows)||rows.length<1||rows.length>50)throw Error("invalid_import");
 const normalized=rows.map(r=>{
 const alegra_id=clean(r.alegra_id,100),name=clean(r.name),invoice_id=clean(r.invoice_id,100);
 if(!alegra_id||!name)throw Error("invalid_import");
 const out:any={alegra_id,name,phone:clean(r.phone,80),email:clean(r.email),invoice_id,invoice_number:clean(r.invoice_number,100),description:clean(r.description,3000),status:clean(r.status,20),as_of:clean(r.as_of,10),total_cents:null,balance_cents:null};
 if(invoice_id){if(!["open","closed"].includes(out.status)||r.total_cents===""||r.balance_cents===""||r.total_cents==null||r.balance_cents==null)throw Error("invalid_import");out.total_cents=cents(r.total_cents);out.balance_cents=cents(r.balance_cents);if(out.balance_cents>out.total_cents||!/^\\d{4}-\\d{2}-\\d{2}$/.test(out.as_of))throw Error("invalid_import");}
 return out;
 });
 const [r]=await sql`select crm.import_alegra(${JSON.stringify(normalized)}::jsonb,${user.id}::uuid) as result`;
 return json(r.result);
 }
 if(action==="alegra_invoices"){const start=Math.max(0,Math.min(100000,Number(b.start)||0));const raw=await alegra("invoices?limit=30&start="+start+"&order_direction=DESC&order_field=id");const list=Array.isArray(raw)?raw:raw.data;if(!Array.isArray(list))throw Error("alegra_response");return json(list.map(i=>({id:i.id,number:i.numberTemplate?.fullNumber??i.numberTemplate?.number??i.id,client:i.client?.name??"",date:i.date,status:i.status,total:i.total,balance:i.balance})));}
 if(action==="alegra_contacts"){const q=encodeURIComponent(clean(b.query,100));const raw=await alegra("contacts?limit=30&type=client&query="+q);const list=Array.isArray(raw)?raw:raw.data;if(!Array.isArray(list))throw Error("alegra_response");return json(list.map(i=>({id:String(i.id),name:i.name,phone:i.phonePrimary??"",email:i.email??""})));}
 return json({error:"unknown_action"},400);
 }catch(e){const m=String(e?.message||"");const allowed=["invalid_amount","invalid_id","name_required","description_required","invalid_payment","invalid_payment_amount","unsettled_account","backup_required","backup_outdated","backup_too_large","backup_failed","confirmation_required","account_not_found","alegra_not_configured","alegra_unavailable","alegra_response","invalid_import"];const code=allowed.find(x=>m.includes(x));return json({error:code||"operation_failed"},code?400:500);}
});