import {createClient} from "@supabase/supabase-js";import {bare,clean} from "./model";
export const db=createClient(import.meta.env.VITE_SUPABASE_URL || "https://opuqwlyauhdzdjaqgzrh.supabase.co",import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_iOYMP4Z5k0BdsxWNRKy2Rg_CPbUP-5o");
const ok=({data,error})=>{if(error)throw Error(error.message);return data};
async function pages(t,id){let rows=[];for(let i=0;;i+=500){const r=ok(await db.from(t).select("*").order(id).range(i,i+499));rows.push(...r);if(r.length<500)return rows}}
async function checkAccount(id){const {data}=await db.auth.getSession();if(!id||data.session?.user?.id!==id)throw Error("Your session changed. Sign in again.")}
export async function load(id){await checkAccount(id);let [records,gs]=await Promise.all([pages("mm_transactions","id"),pages("mm_groups","id")]);return {records,groups:gs.map(g=>({...g.payload,revision:g.revision,owner:g.owner_id===id,editable:g.owner_id===id||g.editor_ids.includes(id)}))}}
export async function mutate(o,id){await checkAccount(id);if(o.type==="restore")return ok(await db.rpc("mm_restore",{rows:o.records.map(clean),groups_data:o.groups.map(bare)}));
const group=o.type.endsWith("Group"),q=db.from(group?"mm_groups":"mm_transactions"),r=o.row;let result;
if(o.type.startsWith("delete"))result=await q.delete().eq("id",r.id).eq("revision",r.revision).select("id");else{let data=group?{id:r.id,payload:bare(r)}:clean(r);if(!r.revision){ok(await q.insert(data));return}const {id,...fields}=data;result=await q.update(fields).eq("id",id).eq("revision",r.revision).select("id")}
if(!ok(result).length)throw Error("This entry changed on another device. Refresh before editing again.")}
