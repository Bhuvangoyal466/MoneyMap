const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const headers = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Cache-Control":"no-store","Content-Type":"application/json"};
const reply = (body: unknown,status=200) => new Response(JSON.stringify(body),{status,headers});
async function post(path:string,body:unknown,key:string) {
  return fetch(base+path,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(body)});
}
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response(null,{headers});
  if(req.method!=="POST")return reply({error:"Use POST"},405);
  try{
    const {name:input,password,action}=await req.json();
    const name=typeof input==="string"?input.trim():"";
    if(!/^[a-z0-9][a-z0-9 ._-]{2,31}$/i.test(name)||typeof password!=="string"||password.length>256||!password.length||!["signup","signin"].includes(action))return reply({error:"Enter a valid name and password."},400);
    if(action==="signup"&&password.length<8)return reply({error:"Use at least 8 characters for the password."},400);
    const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()||"shared";
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip)))).map(x=>x.toString(16).padStart(2,"0")).join("");
    const limit=await post("/rest/v1/rpc/mm_login_allowed",{k:hash},service);
    if(!limit.ok)return reply({error:"Account service unavailable."},503);
    if(!(await limit.json()))return reply({error:"Too many attempts. Try again in ten minutes."},429);
    let email;
    if(action==="signup"){
      email=crypto.randomUUID()+"@accounts.moneymap.invalid";
      const created=await post("/auth/v1/admin/users",{email,password,email_confirm:true,app_metadata:{mm_name:name}},service);
      if(!created.ok)return reply({error:"Could not register. Try a different name or a stronger password."},400);
    }else{
      const found=await post("/rest/v1/rpc/mm_login_address",{login_name:name},service);
      if(!found.ok)return reply({error:"Account service unavailable."},503);
      email=await found.json()||"unassigned@accounts.moneymap.invalid";
    }
    const login=await post("/auth/v1/token?grant_type=password",{email,password},anon);
    if(!login.ok)return reply({error:"Sign-in failed. Check your name and password."},401);
    const {access_token,refresh_token}=await login.json();
    return reply({access_token,refresh_token});
  }catch{return reply({error:"Unable to complete the request."},503)}
});
