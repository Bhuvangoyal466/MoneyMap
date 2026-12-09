import React, {useEffect, useState} from "react";
import {Eye, EyeOff, Map} from "lucide-react";
import {db} from "./store";

const copy = {
  signin: ["Welcome back", "Sign in to your Money Map account.", "Sign in"],
  signup: ["Create your account", "Choose the name and password you’ll use to sign in.", "Create account"],
  email: ["Sign in with email", "Use the email and password from your original account.", "Sign in"],
  setup: ["Finish account setup", "You’re signed in. Choose an account name and set the password you’ll use next time.", "Save sign-in details"],
  reset: ["Recover your account", "Enter the email address you previously used with Money Map.", "Send reset link"],
  password: ["Set your password", "Choose a password for your existing account.", "Save password"],
};

function AuthForm({mode, submit, navigate, signOut}) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const creating = ["signup", "setup", "password"].includes(mode);
  const email = mode === "email" || mode === "reset";
  const [title, description, action] = copy[mode];

  async function onSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setError("");
    if (creating && fields.get("password") !== fields.get("confirmation")) {
      setError("The passwords don’t match. Enter the same password in both fields.");
      return;
    }
    setBusy(true);
    try {
      await submit(fields);
      if (mode === "reset") setSent(true);
    } catch (failure) {
      setError(failure.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <h1>{title}</h1><p className="login-description">{description}</p>
    {sent ? <p role="status">If that email is linked to an account, check your inbox for a password reset link.</p> :
      <form onSubmit={onSubmit}><fieldset disabled={busy}>
        {mode !== "password" && <label className="field">{email ? "Email address" : "Account name"}
          <input name="identity" type={email ? "email" : "text"} required autoComplete={email ? "email" : "username"}
            autoCapitalize="none" spellCheck={false} maxLength={email ? 254 : 32} />
        </label>}
        {mode !== "reset" && <>
          <label className="field" htmlFor="auth-password">{creating ? "New password" : "Password"}</label>
          <div className="password-box">
            <input id="auth-password" name="password" type={visible ? "text" : "password"} required
              minLength={creating ? 8 : 1} maxLength={mode === "email" ? undefined : 256}
              autoComplete={creating ? "new-password" : "current-password"}/>
            <button type="button" onClick={()=>setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}>
              {visible ? <EyeOff/> : <Eye/>}
            </button>
          </div>
          {creating && <><small>Use at least 8 characters.</small><label className="field">Confirm password
            <input name="confirmation" type={visible ? "text" : "password"} autoComplete="new-password" required/>
          </label></>}
        </>}
        {error && <p role="alert" className="err">{error}</p>}
        <button className="primary auth-action" type="submit">{busy ? "Please wait…" : action}</button>
      </fieldset></form>}
    <div className="auth-links">
      {mode === "signin" && <><button disabled={busy} onClick={()=>navigate("signup")}>Create an account</button>
        <button disabled={busy} onClick={()=>navigate("email")}>Use my existing email account</button></>}
      {["email","signin"].includes(mode) && <button disabled={busy} onClick={()=>navigate("reset")}>Recover an email-based account</button>}
      {["signup","reset","email"].includes(mode) && <button disabled={busy} onClick={()=>navigate("signin")}>Back to sign in</button>}
      {["setup","password"].includes(mode) && <button disabled={busy} onClick={signOut}>Sign out</button>}
    </div>
  </>;
}

export function Accounts({children}) {
  const query = new URLSearchParams(location.search);
  const [screen, setScreen] = useState(query.has("existing") ? "email" : "signin");
  const [recovery, setRecovery] = useState(query.has("reset-password"));
  const [session, setSession] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const id = session?.user.id;

  useEffect(()=>{
    const {data:{subscription}} = db.auth.onAuthStateChange((event, next)=>{
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT") {
        setRecovery(false);
        setScreen("signin");
        setProfile(null);
        setError("");
      }
      setSession(next);
    });
    return ()=>subscription.unsubscribe();
  }, []);

  useEffect(()=>{
    let active = true;
    setProfile(null);
    setError("");
    if (!id) return;
    async function identify() {
      const key = "mm-profile:" + id;
      try {
        let name = !navigator.onLine && localStorage.getItem(key);
        if (!name) {
          const result = await db.from("mm_names").select("name").eq("user_id", id).maybeSingle();
          if (result.error) throw result.error;
          name = result.data?.name || "";
        }
        if (active) {
          if (name) localStorage.setItem(key, name);
          setProfile({id, name});
        }
      } catch (failure) {
        if (active) setError(failure.message);
      }
    }
    identify();
    return ()=>{ active = false; };
  }, [id, attempt]);

  function endRecovery() {
    const url = new URL(location.href);
    url.searchParams.delete("reset-password");
    window.history.replaceState(null, "", url);
    setRecovery(false);
  }

  async function signOut() {
    const result = await db.auth.signOut({scope:"local"});
    if (result.error) setError(result.error.message);
    else endRecovery();
  }

  const loading = session === undefined || (id && profile?.id !== id && !error);
  if (id && profile?.id === id && profile.name && !recovery) return children(session, profile.name);
  const mode = id ? (profile?.name ? "password" : "setup") : screen;

  async function submit(fields) {
    const name = String(fields.get("identity") || "").trim();
    const password = fields.get("password");
    if (["setup","signup"].includes(mode) && !/^[a-z0-9][a-z0-9 ._-]{2,31}$/i.test(name)) {
      throw Error("Choose a name of 3–32 characters. Start with a letter or number. Spaces, periods, underscores and hyphens are allowed.");
    }
    if (mode === "reset") {
      const result = await db.auth.resetPasswordForEmail(name, {redirectTo: location.origin + "/?reset-password=1"});
      if (result.error) throw result.error;
      return;
    }
    if (mode === "setup" || mode === "password") {
      const result = await db.auth.updateUser({password});
      if (result.error && result.error.code !== "same_password") throw result.error;
      if (mode === "setup") {
        const claim = await db.rpc("mm_claim_name", {login_name:name});
        if (claim.error) throw Error(claim.error.code === "23505" ? "That account name is taken. Choose another." : claim.error.message);
        setAttempt(value=>value+1);
      }
      endRecovery();
      return;
    }
    if (mode === "email") {
      const result = await db.auth.signInWithPassword({email:name, password});
      if (result.error) throw result.error;
      return;
    }
    const result = await db.functions.invoke("money-map-auth", {body:{action:mode, name, password}});
    if (result.error) {
      let message;
      try { message = (await result.error.context.json()).error; } catch {}
      throw Error(message || "Could not reach Money Map. Check your connection and try again.");
    }
    const signed = await db.auth.setSession(result.data);
    if (signed.error) throw signed.error;
  }

  return <main className="login-screen"><section className="login-panel">
    <div className="brand"><span><Map/></span>Money Map</div>
    {loading ? <p role="status">Opening Money Map…</p> : error ? <>
      <p role="alert">{error}</p><button onClick={()=>setAttempt(value=>value+1)}>Retry</button>
      <button onClick={signOut}>Sign out</button></> :
      recovery && !id ? <><h1>Reset link unavailable</h1><p>This link may have expired. Request a new one to continue.</p>
        <button onClick={()=>{endRecovery();setScreen("reset");}}>Request another link</button></> :
      <AuthForm key={(id || "guest")+mode} mode={mode} submit={submit} navigate={setScreen} signOut={signOut}/>}
  </section></main>;
}
