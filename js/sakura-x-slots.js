import {accountApi} from "./game-account.js?v=288";

const $=id=>document.getElementById(id);
const symbols=['cherry','lemon','grape','melon','seven','x2','x3','x5','bonus'];
const fmt=n=>(n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₵';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const speed=()=>$('turbo').checked ? 0.5 : 1;
let stake=1000,balance=0,free=0,markers=[],busy=false,auto=false,stop=false,ready=false;
const message=text=>$('message').textContent=text;
const post=(action,body)=>accountApi('/api/games/classic/'+action,{method:'POST',body:JSON.stringify(body)});
const icon=id=>'<i class="icon" role="img" aria-label="'+id+'" style="background-position-x:'+symbols.indexOf(id)*12.5+'%"></i>';
const cell=id=>'<div class="cell">'+icon(id)+'</div>';
$('pay').innerHTML=[1,2,3,4,12].map((x,i)=>'<span>'+icon(symbols[i])+'×'+x+'</span>').join('');
const reels=Array.from({length:3},()=>{
  const el=document.createElement('div');
  el.className='reel';
  $('reels').append(el);
  return el;
});
let grid=[['lemon','grape','melon'],['cherry','seven','cherry'],['grape','melon','lemon']];
function paint(hit=null){
  reels.forEach((el,c)=>{
    el.innerHTML='<div class="strip">'+grid.map(row=>cell(row[c])).join('')+'</div>';
    if(hit!=null)el.firstChild.children[hit].classList.add('hit');
  });
}
function update(){
  const lock=busy||!ready||free>0;
  $('balance').textContent=ready?fmt(balance):'—';
  $('stake').value=stake/100;
  for(const id of ['stake','minus','plus','max','auto','bonus'])$(id).disabled=lock;
  $('minus').disabled ||= stake<=1000;
  $('spin').disabled=busy||ready&&!free&&stake>balance;
  $('spin').textContent=!ready?'Обновить':free?'Бонус · '+free:busy?'Спин…':'Крутить';
  $('start').disabled=auto?stop:lock||stake>balance;
  $('start').textContent=auto?'Стоп':'Авто';
}
async function refresh(){
  const me=await accountApi('/api/me');
  balance=Number(me.balanceCents);
  free=Number(me.sakuraXFreeSpins);
  markers=(me.sakuraXXMarkers||[]).filter(m=>m.classic);
  for(const m of markers)grid[Math.floor(m.index/3)][m.index%3]='x'+m.value;
  ready=true;
  update();
}
async function splash(title,subtitle,factor){
  const el=$('show');
  el.firstChild.textContent=title;
  el.lastChild.textContent=subtitle;
  el.hidden=false;
  if(!reduced){
    el.firstChild.animate([{transform:'scale(.25) rotate(-12deg)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:480*factor,easing:'ease-out'});
    for(let i=0;i<14;i++){
      const coin=document.createElement('i');
      coin.style.cssText='position:absolute;left:'+i*7+'%;top:-12%;height:10%;width:5%;border-radius:50%;background:var(--gold);box-shadow:2px 0 #b66202';
      el.append(coin);
      coin.animate([{transform:'translateY(0)'},{transform:'translateY(1200%) rotateY(900deg)'}],{duration:900*factor,delay:i*40*factor});
    }
  }
  await wait(1550*factor);
  el.hidden=true;
  el.querySelectorAll('i').forEach(i=>i.remove());
}
function count(amount,factor){
  if(!amount||reduced){$('win').textContent=fmt(amount);return Promise.resolve()}
  const start=performance.now();
  return new Promise(resolve=>{
    function frame(now){
      const t=Math.max(0,Math.min(1,(now-start)/(650*factor)));
      $('win').textContent=fmt(Math.round(amount*(1-(1-t)**3)));
      if(t<1)requestAnimationFrame(frame);else resolve();
    }
    requestAnimationFrame(frame);
  });
}
async function spinOnce(){
  const factor=speed(),start=performance.now();
  $('win').textContent=fmt(0);
  message(free?'БОНУС · ОСТАЛОСЬ '+free:'БАРАБАНЫ ВРАЩАЮТСЯ');
  paint();
  // Animate a repeating strip while waiting for the server. No per-frame DOM replacement.
  const loops=reels.map((el,c)=>{
    if(reduced)return;
    const strip=el.firstChild;
    const cycle=grid.map(row=>cell(row[c])).join('')+Array.from({length:3},()=>cell(symbols[Math.floor(Math.random()*5)])).join('');
    strip.innerHTML=cycle+cycle;
    for(const m of markers.filter(m=>m.index%3===c)){
      const pin=document.createElement('div');
      pin.className='cell';
      pin.style.cssText='position:absolute;left:0;right:0;background:#ffe5a0;top:'+Math.floor(m.index/3)*100/3+'%';
      pin.innerHTML=icon('x'+m.value);
      el.append(pin);
    }
    return strip.animate([{transform:'translateY(-200%)'},{transform:'translateY(0)'}],{iterations:Infinity,duration:320*factor});
  });
  let r;
  try{
    r=await post('spin',{stakeCents:stake,expectedFree:free});
    await wait(Math.max(0,800*factor-(performance.now()-start)));
    await Promise.all(reels.map(async(el,c)=>{
      await wait(220*c*factor);
      if(!loops[c])return;
      const strip=el.firstChild;
      const phase=loops[c].effect.getComputedTiming().progress??0;
      loops[c].cancel();
      strip.insertAdjacentHTML('afterbegin',r.grid.map(row=>cell(row[c])).join(''));
      await strip.animate([{transform:'translateY('+(-300+phase*200)+'%)'},{transform:'translateY(2%)',offset:.9},{transform:'translateY(0)'}],{duration:360*factor,easing:'cubic-bezier(.15,.55,.3,1)'}).finished;
    }));
    grid=r.grid;
  }finally{loops.forEach(a=>a?.cancel());paint(r?.winRow)}
  balance=r.balanceCents;
  free=r.freeSpins;
  markers=r.xMarkers;
  update();
  message(r.multiplier?'ВЫИГРЫШ ×'+r.multiplier:'БЕЗ ВЫИГРЫША');
  await Promise.all([count(r.payoutCents,factor),r.jackpot?splash('JACKPOT',fmt(r.payoutCents),factor):null]);
  if(r.awardedFreeSpins)await splash('BONUS',free+' ВРАЩЕНИЙ',factor);
  return r;
}
async function bonusRun(){
  let sum=0;
  while(free&&!document.hidden){
    await wait(420*speed());
    if(document.hidden)break;
    const r=await spinOnce();
    sum+=r.payoutCents;
  }
  if(!free){message('БОНУС · ИТОГО ЗА СЕССИЮ');$('win').textContent=fmt(sum)}
}
async function run(target=null){
  if(busy)return;
  const resuming=free>0;
  busy=true;auto=target!==null;stop=false;update();
  try{
    await refresh();
    if(resuming||free){if(free)await bonusRun();return}
    const limit=target??1;
    for(let done=0;done<limit;done++){
      if(done)await wait(450*speed());
      if(stop||document.hidden)break;
      if(stake>balance){message('НЕДОСТАТОЧНО МОНЕТ');break}
      await spinOnce();
      if(free)await bonusRun();
    }
  }catch(error){await recover(error)}
  finally{busy=false;auto=false;stop=false;update()}
}
async function buy(price){
  if(busy||free||!ready)return;
  busy=true;update();
  try{
    const r=await post('buy-bonus',{priceCents:price});
    balance=r.balanceCents;free=r.freeSpins;markers=[];
    update();
    await splash('BONUS',free+' ВРАЩЕНИЙ',speed());
    await bonusRun();
  }catch(error){await recover(error)}
  finally{busy=false;update()}
}
async function recover(error){
  ready=false;
  await refresh().catch(()=>{});
  message(error.message);
}
function change(n){
  stake=Math.min(1e9,Math.max(1000,Math.round(n)||1000));
  update();
}
$('stake').onchange=e=>change(Number(e.target.value.replace(',','.'))*100);
$('minus').onclick=()=>change(stake-1000);
$('plus').onclick=()=>change(stake+1000);
$('max').onclick=()=>change(balance);
$('info').onclick=()=>$('rules').showModal();
$('price').onchange=()=>$('confirm').disabled=Number($('price').value)>balance;
$('bonus').onclick=()=>{$('price').onchange();$('shop').showModal()};
$('shop').onsubmit=e=>{if(e.submitter===$('confirm'))buy(Number($('price').value))};
$('start').onclick=()=>{if(auto){stop=true;update()}else run(Number($('auto').value))};
$('spin').onclick=()=>ready?run():init();
function pause(){stop=true}
window.addEventListener('pagehide',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
async function init(){
  busy=true;update();
  try{await refresh();paint();message('ТРИ ЛИНИИ')}
  catch(e){message(e.message)}
  finally{busy=false;update()}
  if(free&&ready&&!document.hidden)run();
}
window.addEventListener('pageshow',e=>{if(e.persisted&&!busy)init()});
paint();init();
