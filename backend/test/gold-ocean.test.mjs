import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
test("Gold Fish uses shark quadrant and bounded, reusable effects",async()=>{
  assert.match(read("gold-fish.css"),/#shark\{[^}]*background-position:100% 100%/);
  for(const [cores,reduced,particles] of [[2,false,6],[8,false,16],[8,true,0]]){
    let spawned=0;
    const played=[],nodes={};
    const make=id=>({style:{},classList:{toggle(){}},append(){},setAttribute(){},
      querySelectorAll:()=>[],animate(){played.push(id);return {finished:Promise.resolve()}}});
    const env={document:{getElementById:id=>nodes[id]??=make(id),addEventListener(){},
      createElement:()=>{spawned++;return make("bubble")}},
      navigator:{hardwareConcurrency:cores},matchMedia:()=>({matches:reduced})};
    vm.runInNewContext(read("js/gold-ocean.js").replaceAll("export ",""),env);
    for(let i=0;i<5;i++){
      await env.animate({level:1,active:true,factor:110},"cast");
      assert.equal(nodes.catch.style.visibility,"visible");
      await env.animate({level:2,active:false,factor:0},"dive");
      assert.equal(nodes.rig.style.visibility,"hidden");
      assert.equal(nodes.shark.style.visibility,"hidden");
    }
    assert.equal(spawned,particles);
    assert.equal(played.includes("shark"),!reduced);
    assert.equal(played.includes("burst"),cores>4&&!reduced);
    if(reduced)assert.equal(played.length,0);
  }
});
