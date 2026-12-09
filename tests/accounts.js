import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";

test("account registration, ledger isolation and member-only splits", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`create schema auth;
      create role anon; create role authenticated; create role service_role;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
        is_anonymous boolean default false, raw_app_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('app.uid',true),'')::uuid$$;
      grant usage on schema auth to anon,authenticated;`);
    for (const file of ["001_money_map", "002_private_accounts", "003_account_metadata"]) {
      await pg.exec(readFileSync(new URL("../supabase/migrations/"+file+".sql", import.meta.url), "utf8"));
    }
    const ids = [];
    for (const name of ["Owner", "Friend", "Stranger"]) {
      const id = crypto.randomUUID();
      ids.push(id);
      await pg.query("insert into auth.users values ($1,$2,now(),false,$3)", [id,name+"@example.test",JSON.stringify({mm_name:name})]);
    }
    assert.equal((await pg.query("select mm_login_address('OWNER') as address")).rows[0].address, "Owner@example.test");
    await assert.rejects(pg.query("insert into auth.users(id,raw_app_meta_data) values ($1,$2)", [crypto.randomUUID(),JSON.stringify({mm_name:"owner"})]));
    await pg.exec("set role authenticated");
    const signIn = id => pg.query("select set_config('app.uid',$1,false)", [id]);
    await signIn(ids[0]);
    const group = {id:crypto.randomUUID(),title:"Dinner",members:["Owner","Friend"],readers:["Friend"],bills:[],payments:[]};
    const entry = {id:crypto.randomUUID(),day:"2026-12-09",paise:25000,flow:"Expense",category:"Food",method:"UPI",note:"Lunch",source:"Manual"};
    await pg.query("select mm_restore($1,$2)", [JSON.stringify([entry]),JSON.stringify([group])]);
    await signIn(ids[1]);
    assert.equal((await pg.query("select id from mm_groups")).rows.length, 1);
    assert.equal((await pg.query("update mm_groups set payload=payload returning id")).rows.length, 0);
    assert.equal((await pg.query("select id from mm_transactions")).rows.length, 0);
    await signIn(ids[2]);
    assert.equal((await pg.query("select id from mm_groups")).rows.length, 0);
    await pg.exec("reset role; set role anon");
    await assert.rejects(pg.query("select id from mm_groups"));
    await assert.rejects(pg.query("select mm_shared($1)", [group.id]));
  } finally {
    await pg.close();
  }
});
