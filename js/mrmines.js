import { accountApi, hasTelegramAccount } from "./game-account.js?v=288";
import { CELLS, odds, startBoard, move, publicBoard } from "../backend/src/mines-rules.mjs";

const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat("ru-RU", {maximumFractionDigits:2});
const coins = cents => money.format(cents / 100) + " ₵";
const factor = value => (value / 100).toLocaleString("ru-RU", {minimumFractionDigits:2,maximumFractionDigits:4}) + "×";
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const live = hasTelegramAccount();
const demoKey = "arcade.mrmines.demo.v1";
let demo = {board:null, balanceCents:1000000};
try { if (!live) demo = JSON.parse(sessionStorage.getItem(demoKey)) || demo; } catch {}
let board = null, balance = 0, ready = false, busy = false, auto = false, stopping = false;
let audio, sound = false;
const active = () => board?.phase === "active";
const count = () => Number($("bombs").value);
const stake = () => Math.round($("stake").valueAsNumber * 100);
const stakeOK = () => Number.isInteger(stake()) && stake() >= 1000 && stake() <= Math.min(balance, 1e9);
const status = message => { $("status").textContent = message; };

async function request(action, data = {}) {
  const input = {...data, roundId:board?.id || null};
  let result;
  if (live) {
    const options = action === "state" ? {} : {method:"POST", body:JSON.stringify(input)};
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      result = await accountApi("/api/games/mines/" + action, {...options, signal:controller.signal});
    } finally { clearTimeout(timer); }
  } else {
    if (action === "start") {
      if (demo.board?.phase === "active") throw new Error("Сначала завершите раунд");
      demo.board = startBoard(input, demo.balanceCents, crypto.randomUUID(), n => Math.floor(Math.random()*n));
      demo.balanceCents -= input.stakeCents;
    } else if (action !== "state") {
      move(demo.board, action, input.cell);
      if (demo.board.phase === "won") demo.balanceCents += publicBoard(demo.board).payoutCents;
    }
    result = {board:publicBoard(demo.board), balanceCents:demo.balanceCents};
    try { sessionStorage.setItem(demoKey, JSON.stringify(demo)); } catch {}
  }
  board = result.board;
  balance = result.balanceCents;
  ready = true;
}

const cells = Array.from({length:CELLS}, (_, i) => {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "cell";
  el.innerHTML = '<svg aria-hidden="true"><use href="#lock"/></svg>';
  el.onclick = () => guarded(() => pick(i));
  $("grid").append(el);
  return el;
});
for (let n = 1; n < CELLS; n++) $("bombs").add(new Option(String(n), String(n)));
$("bombs").value = "3";
function targets() {
  const previous = Number($("target").value) || 3;
  $("target").replaceChildren();
  for (let k = 1; k <= CELLS-count(); k++) $("target").add(new Option(String(k),String(k)));
  $("target").value = String(Math.min(previous,CELLS-count()));
}

function paint() {
  const playing = active(), locked = busy || auto || playing;
  const bombs = playing ? board.bombs : count();
  $("balance").textContent = ready ? coins(balance) : "—";
  $("safe").textContent = CELLS-bombs-(playing ? board.opened.length : 0);
  for (const [i, cell] of cells.entries()) {
    const symbol = board?.opened.includes(i) ? "note" : board?.mines?.includes(i) ? "bomb" : "lock";
    cell.querySelector("use").setAttribute("href","#"+symbol);
    cell.classList.toggle("safe", symbol === "note");
    cell.classList.toggle("mine", symbol === "bomb");
    cell.setAttribute("aria-label", "Сейф "+(i+1)+" · "+({note:"купюра",bomb:"бомба",lock:"закрыт"})[symbol]);
    cell.disabled = !ready || !playing || busy || auto || symbol !== "lock";
  }
  const ladder = $("ladder");
  ladder.replaceChildren();
  const first = Math.max(1,Math.min((playing ? board.opened.length : 0)+1, CELLS-bombs-4));
  for (let k = first; k <= Math.min(first+4,CELLS-bombs); k++) {
    const b = document.createElement("b");
    b.textContent = factor(odds(bombs,k)); ladder.append(b);
  }
  for(const el of document.querySelectorAll("#stake,#bombs,#rounds,#target,[data-delta],[data-ratio]")) el.disabled = locked;
  $("play").disabled = busy || auto || (ready && (playing ? !board.opened.length : !stakeOK()));
  $("play").textContent = !ready ? "Обновить состояние" : playing ? (board.opened.length ? "Забрать "+coins(board.payoutCents) : "Откройте сейф") : "Ставка · "+coins(Number.isFinite(stake()) ? stake() : 0);
  $("run").disabled = auto ? stopping : (!ready || busy || playing || !stakeOK());
  $("run").textContent = auto ? (stopping ? "Завершаем раунд…" : "Остановить автоставку") : "Запустить автоставку";
}
function announce() {
  status(!board ? "Выберите ставку и количество бомб." : active() ? "Открыто купюр: "+board.opened.length : board.phase === "lost" ? "Бомба! Ставка проиграна." : "Выплата "+coins(board.payoutCents)+" · "+factor(board.multiplier));
}
async function sync() {
  await request("state");
  if (active()) {
    $("stake").value = board.stakeCents / 100;
    $("bombs").value = board.bombs;
    targets();
  }
  announce();
}
async function guarded(fn) {
  if (busy || auto) return;
  busy = true; paint();
  try { await fn(); }
  catch (error) { await recover(error); }
  finally { busy = false; paint(); }
}
async function recover(error) {
  ready = false;
  try { await sync(); } catch {}
  status((error.name === "AbortError" ? "Сервер долго отвечает" : error.message) + (ready ? " · Баланс обновлён." : " · Обновите состояние."));
}

function tone(freq, end) {
  if (!sound || !audio) return;
  const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.setValueAtTime(freq,t); osc.frequency.exponentialRampToValueAtTime(end,t+.18);
  gain.gain.setValueAtTime(.055,t); gain.gain.exponentialRampToValueAtTime(.001,t+.2);
  osc.connect(gain); gain.connect(audio.destination); osc.start(t); osc.stop(t+.21);
}
let effectTimer;
function clearEffect() {
  clearTimeout(effectTimer);
  $("field").classList.remove("blast","ripple");
  for (const cell of cells) cell.classList.remove("origin");
}
function effect(i, lost) {
  clearEffect();
  tone(lost ? 175 : 510, lost ? 42 : 790);
  if (!$("motion").checked || document.hidden) return;
  const field = $("field"), x = i%5, y = Math.floor(i/5);
  const reach = Math.hypot(Math.max(x,4-x),Math.max(y,4-y));
  field.style.setProperty("--x", (cells[i].offsetLeft + cells[i].offsetWidth / 2) + "px");
  field.style.setProperty("--y", (cells[i].offsetTop + cells[i].offsetHeight / 2) + "px");
  for (const [j,cell] of cells.entries()) {
    const dx = j%5-x, dy = Math.floor(j/5)-y, d = Math.hypot(dx,dy);
    cell.style.setProperty("--delay", (d/reach*(lost ? 140 : 580))+"ms");
    if (lost) {
      cell.style.setProperty("--dx", (dx*55)+"%"); cell.style.setProperty("--dy", (dy*60)+"%");
      cell.style.setProperty("--angle", (dx*14+dy*3)+"deg");
    }
  }
  cells[i].classList.add("origin");
  field.classList.add(lost ? "blast" : "ripple");
  effectTimer = setTimeout(clearEffect, lost ? 900 : 1000);
}
async function start() {
  clearEffect();
  await request("start",{stakeCents:stake(),bombs:count()}); announce(); paint();
}
async function pick(i) {
  if (!active() || board.opened.includes(i)) return;
  await request("pick",{cell:i}); paint(); announce();
  effect(i,board.phase === "lost");
}
async function collect() {
  await request("cashout"); tone(460,920); announce(); paint();
}
$("play").onclick = () => guarded(() => !ready ? sync() : active() ? collect() : start());
$("run").onclick = async () => {
  if (auto) {stopping = true; paint(); return;}
  if (busy || !ready || active() || !stakeOK()) return;
  const total = Number($("rounds").value), picks = Number($("target").value);
  auto = true; stopping = false; paint();
  try {
    for (let round = 1; !stopping && (!total || round <= total); round++) {
      if (!stakeOK()) {status("Автоставка остановлена: недостаточно монет."); break;}
      await start();
      for (let n = 0; !stopping && !document.hidden && active() && n < picks; n++) {
        const closed = cells.map((_,i)=>i).filter(i=>!board.opened.includes(i));
        await pick(closed[Math.floor(Math.random()*closed.length)]);
        if (stopping) break;
      }
      if (active() && board.opened.length) await collect();
      if(active()) {status("Продолжите раунд вручную"); break;}
      status("Авто · "+round+(total ? "/"+total : "")+" · "+$("status").textContent);
      if (!stopping && (!total || round < total)) await sleep(80);
    }
  } catch (error) { await recover(error); }
  finally {auto = false; stopping = false; paint();}
};
document.addEventListener("visibilitychange",()=>{if(document.hidden && auto){stopping = true;paint();}});
$("stake").oninput = paint;
$("bombs").onchange = () => { targets(); paint(); };
for(const button of document.querySelectorAll("[data-delta],[data-ratio]")) button.onclick = () => {
  const value = Number($("stake").value) || 10;
  $("stake").value = Math.max(10, Math.min(1e7,Math.floor(button.dataset.ratio ? value*Number(button.dataset.ratio) : value+Number(button.dataset.delta))));
  paint();
};
$("settings").onclick = () => {
  $("options").hidden = !$("options").hidden;
  $("settings").setAttribute("aria-expanded",String(!$("options").hidden));
};
$("sound").onclick = async () => {
  try {
    if (!sound) {audio ||= new (window.AudioContext || window.webkitAudioContext)(); await audio.resume();}
    sound = !sound; $("sound").setAttribute("aria-pressed",String(sound));
    $("sound").setAttribute("aria-label", sound ? "Выключить звук" : "Включить звук"); tone(440,600);
  } catch {status("Звук недоступен на устройстве");}
};
$("motion").checked = !matchMedia("(prefers-reduced-motion: reduce)").matches;
$("motion").onchange = () => $("field").classList.toggle("quiet",!$("motion").checked);
$("mode").textContent = live ? "₵ · ARCADE" : "ДЕМО · ₵";
targets(); guarded(sync);
