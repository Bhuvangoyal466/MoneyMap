import {uid} from "./model.js";
// A repeating entry is marked in the existing `source` column as
// "monthly:<series id>:<day of month>" (or "stopped:..."), so no migration is needed.
const tag=/^(monthly|stopped):([^:]+):(\d{1,2})$/;
export function repeatInfo(source){const m=String(source??"").match(tag);return m?{active:m[1]==="monthly",series:m[2],day:Number(m[3])}:null}
const inMonth=(month,day)=>{const [y,m]=month.split("-").map(Number);return month+"-"+String(Math.min(day,new Date(y,m,0).getDate())).padStart(2,"0")};
const nextMonth=month=>{const [y,m]=month.split("-").map(Number);return m===12?(y+1)+"-01":y+"-"+String(m+1).padStart(2,"0")};
export function repeatSource(row,on){const info=repeatInfo(row.source);if(!on)return info?"stopped:"+info.series+":"+info.day:row.source;
 // Keep the original day (e.g. 31) when this date is just that day shortened for the month.
 const day=info&&inMonth(row.day.slice(0,7),info.day)===row.day?info.day:Number(row.day.slice(8));return "monthly:"+(info?info.series:row.id)+":"+day}
export function activeSeries(records){const latest=new Map();for(const r of records){const i=repeatInfo(r.source);if(i&&(!latest.has(i.series)||r.day>latest.get(i.series).day))latest.set(i.series,r)}return [...latest.values()].filter(r=>repeatInfo(r.source).active)}
export function dueEntries(records,now){return activeSeries(records).flatMap(last=>{const day=inMonth(nextMonth(last.day.slice(0,7)),repeatInfo(last.source).day);if(day>now)return [];const {revision,...rest}=last;return [{last,row:{...rest,id:uid(),day}}]})}

const key=s=>String(s??"").trim().toLowerCase();
const newest=records=>[...records].sort((a,b)=>b.day.localeCompare(a.day));
export function remembered(records,note){const k=key(note);return k?newest(records).find(r=>key(r.note)===k):undefined}
export function merchants(records){const seen=new Map();for(const r of newest(records)){const k=key(r.note);if(k&&k.length<=80&&!seen.has(k))seen.set(k,r.note.trim())}return [...seen.values()].slice(0,100)}

export function filterRows(records,{search="",from="",to="",category="",method=""}){const q=key(search);return newest(records).filter(r=>(!q||key([r.note,r.category,r.method,r.day].join(" ")).includes(q))&&(!from||r.day>=from)&&(!to||r.day<=to)&&(!category||r.category===category)&&(!method||r.method===method))}
export function totals(rows){const add=f=>rows.reduce((s,r)=>s+(r.flow===f?r.paise:0),0),income=add("Income"),expense=add("Expense");return {income,expense,net:income-expense}}
