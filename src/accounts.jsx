import React,{useEffect,useState} from "react";
import {Map} from "lucide-react";
import {Form,Field} from "./forms";
import {db} from "./store";

export function Accounts({children}) {
  const [session,setSession]=useState(undefined);
  const [profile,setProfile]=useState(null);
  const [signup,setSignup]=useState(false);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  const legacy=new URLSearchParams(location.search).has("existing");
  useEffect(()=>{
    const {data:{subscription}}=db.auth.onAuthStateChange((_,next)=>setSession(next));
    return ()=>subscription.unsubscribe();
  },[]);
  const id=session?.user?.id;
  useEffect(()=>{
    let alive=true;
    setProfile(null);setError("");
    if(!id)return;
    const key="mm-profile:"+id;
    async function identify(){
      try {
        if(!navigator.onLine && localStorage.getItem(key)) {
          if(alive)setProfile({id,name:localStorage.getItem(key)});return;
        }
        const {data,error}=await db.from("mm_names").select("name").eq("user_id",id).maybeSingle();
        if(error)throw error;
        if(alive){
          if(data)localStorage.setItem(key,data.name);
          setProfile({id,name:data?.name||""});
        }
      }catch(e){if(alive)setError(e.message)}
    }
    identify();return ()=>{alive=false};
  },[id,retry]);
  if(id&&profile?.id===id&&profile.name)return children(session,profile.name);
  const loading=session===undefined||(id&&profile?.id!==id&&!error);
  const claim=id&&profile?.id===id;
  async function submit(fields){
    const name=String(fields.get("name")||"").trim(),password=fields.get("password");
    if(claim){
      const {error}=await db.rpc("mm_claim_name",{login_name:name});
      if(error)throw error;setRetry(x=>x+1);return;
    }
    if(legacy){
      const {error}=await db.auth.signInWithPassword({email:name,password});
      if(error)throw error;return;
    }
    const {data,error}=await db.functions.invoke("money-map-auth",{body:{action:signup?"signup":"signin",name,password}});
    if(error){let message;try{message=(await error.context.json()).error}catch{}throw Error(message||"Could not reach the account service.")}
    const signed=await db.auth.setSession(data);if(signed.error)throw signed.error;
  }
  return <main className="login-screen"><div className="login-panel"><div className="brand"><span><Map/></span>Money Map</div><h1>{loading?"Opening Money Map…":claim?"Choose your account name":legacy?"Existing account":signup?"Create your account":"Welcome back"}</h1>
  {loading?null:error?<><p role="alert">{error}</p><button onClick={()=>setRetry(x=>x+1)}>Retry</button><button onClick={()=>db.auth.signOut()}>Sign out</button></>:<Form key={claim?"claim":signup?"signup":"signin"} label={claim?"Save name":signup?"Create account":"Sign in"} save={submit}>
  {!legacy&&!claim&&<div className="switch">{["Sign in","Create account"].map((label,i)=><button key={label} type="button" className={signup===!!i?"sel":""} aria-pressed={signup===!!i} onClick={()=>setSignup(!!i)}>{label}</button>)}</div>}
  <Field name={legacy&&!claim?"Previous email":"Account name"}><input name="name" required type={legacy&&!claim?"email":"text"} autoComplete="username" minLength={3} maxLength={legacy&&!claim?254:32} pattern={legacy&&!claim?undefined:"[A-Za-z0-9][A-Za-z0-9 ._\\-]{2,31}"} /></Field>
  {(signup||claim)&&<small>Choose a unique name of 3–32 characters, starting with a letter or number.</small>}
  {!claim&&<Field name="Password"><input name="password" required type="password" minLength={signup?8:1} maxLength={legacy?undefined:256} autoComplete={signup?"new-password":"current-password"}/></Field>}
  {signup&&<small>Use at least 8 characters for your password.</small>}
  </Form>}
  {!loading&&!id&&!signup&&<p><a href={legacy?"/":"/?existing=1"}>{legacy?"Sign in with an account name":"Already have an email-based account?"}</a></p>}</div></main>;
}
