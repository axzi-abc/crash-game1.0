const control=(key,slot)=>document.getElementById("autoCashout"+key+slot);
export function bindTargets(engine){
  engine.readTarget=slot=>control("Toggle",slot).checked
    ? Math.max(1.01,Math.min(10000,Number(control("Multiplier",slot).value)||2)):null;
  engine.pauseAuto=()=>{
    for(const id of ["autoBetToggle","autoBetToggle2"])document.getElementById(id).checked=false;
  };
  const editing=new Set();
  const sync=()=>{
    for(const slot of [1,2]){
      const bet=engine.bets.find(b=>b.slot===slot);
      const input=control("Multiplier",slot),toggle=control("Toggle",slot);
      input.disabled=toggle.disabled=engine.pending;
      if(bet&&!bet.cashedOut&&!editing.has(slot)){
        toggle.checked=!!bet.target;
        if(bet.target)input.value=String(bet.target);
      }
    }
  };
  for(const slot of [1,2]){
    const submit=async()=>{
      const target=engine.readTarget(slot);
      editing.add(slot);
      try{await engine.setTarget(slot,target);}
      finally{editing.delete(slot);sync();}
    };
    control("Toggle",slot).addEventListener("change",submit);
    control("Multiplier",slot).addEventListener("change",()=>{
      if(control("Toggle",slot).checked)void submit();
    });
  }
  for(const event of ["bet","balance","pending","countdown","start","cashout"])engine.addEventListener(event,sync);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)engine.pauseAuto()});
  sync();
}
