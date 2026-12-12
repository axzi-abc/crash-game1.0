import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const read=file=>readFileSync(new URL("../../js/"+file+".js",import.meta.url),"utf8")
 .replace(/^import .*$/gm,"").replaceAll("export ","");
function fixture(){
 let now=0;
 const els=new Map();
 function get(id){
  if(!els.has(id))els.set(id,{checked:false,value:"100",style:{getPropertyValue(){},setProperty(){}},
   setAttribute(){},classList:{toggle(){}},addEventListener(e,fn){this[e]=fn},getAnimations:()=>[],animate(){}});
  return els.get(id);
 }
 const doc={hidden:false,getElementById:get,querySelectorAll:()=>[],addEventListener(){}};
 const context={window:doc,document:doc,EventTarget,CustomEvent,performance:{now:()=>now},setTimeout(){},
  setInterval(){return 1},hasTelegramAccount:()=>false,motor:()=>()=>{},
  crypto:{getRandomValues:a=>a.fill(3500000000)}};
 vm.runInNewContext(["math","engine","crash-controls","overheat"].map(read).join("\n")+"\nthis.e=engine;this.process=processAutoBets",context);
 return {get,e:context.e,auto:context.process,doc,tick:t=>{now=t;context.e.tick()}};
}
test("OVERHEAT independent auto orders, target edits, cashout and stop",async()=>{
 const {get,e,auto,tick}=fixture();
 for(const slot of [1,2]){
  get("autoBetToggle"+(slot===1?"":"2")).checked=true;
  get("autoCashoutToggle"+slot).checked=true;
  get("autoCashoutMultiplier"+slot).value=String(slot+1);
 }
 await auto();await auto();
 assert.equal(e.bets.length,2);
 assert.equal(e.balance,80000);
 assert.equal(e.bets[0].target,2);
 assert.equal(e.bets[1].target,3);
 get("autoCashoutMultiplier1").value="1.5";
 get("autoCashoutMultiplier1").change();
 assert.equal(e.bets[0].target,1.5);
 tick(7001);tick(13001);
 assert.equal(e.balance,95000);
 assert.equal(e.bets[1].cashedOut,false);
 tick(22001);tick(22041);
 assert.equal(e.balance,125000);
 assert.equal(e.bets[1].at,3);
 e.pauseAuto();e.beginCountdown();await auto();
 assert.equal(e.bets.length,0);
});
test("OVERHEAT no automatic second slot alone or hidden purchases",async()=>{
 const {get,e,auto,doc}=fixture();
 get("autoBetToggle2").checked=true;
 await auto();assert.equal(e.bets.length,0);
 doc.hidden=true;get("autoBetToggle").checked=true;
 await auto();assert.equal(e.bets.length,0);
 doc.hidden=false;get("autoBetToggle2").checked=false;
 await auto();assert.equal(e.bets.length,1);
 get("autoCashoutMultiplier1").value="2.5";
 get("autoCashoutToggle1").checked=true;
 await get("autoCashoutToggle1").change();
 assert.equal(e.bets[0].target,2.5);
});
