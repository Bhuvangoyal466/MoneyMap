import test from "node:test";import assert from "node:assert/strict";
import {fresh,checkRow} from "../src/model.js";
import {repeatSource,dueEntries,remembered,merchants,filterRows,totals} from "../src/features.js";
const row=(o)=>({...fresh(),paise:100,...o});
test("monthly entries fall due once, keep their day and can be stopped",()=>{
  const rent=row({id:"a",day:"2026-01-31",note:"Rent",category:"Bills",revision:3});rent.source=repeatSource(rent,true);
  assert.equal(dueEntries([rent],"2026-02-27").length,0);
  const [feb]=dueEntries([rent],"2026-02-28");assert.equal(feb.row.day,"2026-02-28");assert.equal(feb.row.revision,undefined);assert.notEqual(feb.row.id,"a");checkRow(feb.row);
  const added={...feb.row,source:repeatSource(feb.row,true)};
  assert.equal(dueEntries([rent,added],"2026-03-30").length,0);
  assert.equal(dueEntries([rent,added],"2026-03-31")[0].row.day,"2026-03-31");
  assert.equal(dueEntries([rent,{...added,source:repeatSource(added,false)}],"2026-12-31").length,0);
  assert.equal(repeatSource(row({}),false),"Manual");
  const dec=row({id:"d",day:"2026-12-05"});dec.source=repeatSource(dec,true);assert.equal(dueEntries([dec],"2027-01-05")[0].row.day,"2027-01-05");
});
test("remembers the newest entry for a merchant",()=>{
  const list=[row({note:"Zomato",day:"2026-01-01",method:"Cash"}),row({note:"zomato ",day:"2026-02-01",method:"Card"})];
  assert.equal(remembered(list," ZOMATO").method,"Card");assert.equal(remembered(list,""),undefined);assert.equal(remembered(list,"Zom"),undefined);assert.equal(merchants(list).length,1);
});
test("ledger filters combine and total",()=>{
  const list=[row({day:"2026-01-01",paise:500}),row({day:"2026-01-15",paise:700,method:"Cash"}),row({day:"2026-02-01",paise:900,flow:"Income",category:"Salary",method:"Bank"})];
  assert.equal(filterRows(list,{from:"2026-01-01",to:"2026-01-15"}).length,2);
  assert.equal(filterRows(list,{category:"Food",method:"Cash"}).length,1);
  assert.deepEqual(totals(filterRows(list,{})),{income:900,expense:1200,net:-300});
});
