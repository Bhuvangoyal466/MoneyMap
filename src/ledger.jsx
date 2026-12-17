import React,{useState} from "react";
import {Upload,Plus} from "lucide-react";
import {money,expenses,incomes,methods} from "./model";
import {filterRows,totals} from "./features";
import {Field,opts} from "./forms";
import {Rows} from "./overview";

const blank={search:"",from:"",to:"",category:"",method:""};

export function Ledger({records,open}){
  const [filter,setFilter]=useState(blank);
  const set=name=>e=>setFilter({...filter,[name]:e.target.value});
  const filtered=Object.values(filter).some(Boolean);
  const rows=filterRows(records,filter), all=totals(rows);
  const months=[...new Set(rows.map(r=>r.day.slice(0,7)))];

  return <>
    <div className="heading"><div><small className="kicker">PERSONAL FINANCE</small><h1>Transaction ledger</h1></div>
      <div className="actions"><button onClick={()=>open("Import")}><Upload/>Import</button><button className="primary" onClick={()=>open("Transaction")}><Plus/>Add transaction</button></div></div>
    <input aria-label="Search transactions" placeholder="Search merchant, category or method" value={filter.search} onChange={set("search")}/>
    <div className="filters">
      <Field name="From"><input type="date" value={filter.from} max={filter.to||undefined} onChange={set("from")}/></Field>
      <Field name="To"><input type="date" value={filter.to} min={filter.from||undefined} onChange={set("to")}/></Field>
      <Field name="Category"><select value={filter.category} onChange={set("category")}><option value="">All categories</option><optgroup label="Expense">{opts(expenses)}</optgroup><optgroup label="Income">{opts(incomes)}</optgroup></select></Field>
      <Field name="Method"><select value={filter.method} onChange={set("method")}><option value="">All methods</option>{opts(methods)}</select></Field>
    </div>
    <div className="line"><small>{rows.length} {rows.length===1?"transaction":"transactions"}</small>{filtered&&<button className="plain" onClick={()=>setFilter(blank)}>Clear filters</button>}</div>
    <div className="stats">{[["Income",all.income],["Expenses",all.expense],["Net",all.net]].map(([name,value])=><div className="card metric" key={name}><small>{name}</small><strong>{money(value)}</strong></div>)}</div>
    {months.length?months.map(month=>{const list=rows.filter(r=>r.day.startsWith(month)), sub=totals(list);
      return <section className="card spaced" key={month}>
        <div className="line"><h2>{new Date(month+"-15T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</h2><small>In {money(sub.income)} · Out {money(sub.expense)}</small></div>
        <Rows rows={list} edit={r=>open("Transaction",r)}/>
      </section>}):<p>No matching transactions.</p>}
  </>;
}
