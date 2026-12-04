// Векторные иконки и иллюстрации (без внешних картинок — всё работает офлайн).
let uid = 0;
const gid = (p) => `${p}${uid++}`;

export const GAMES = [
  { id: "crash", href: "crash.html", name: "Crash", sub: "Множитель ×", cls: "g-crash" },
  { id: "roulette", href: "roulette.html", name: "Рулетка", sub: "Классика", cls: "g-roulette" },
  { id: "dice", href: "dice.html", name: "Кубик", sub: "Dice", cls: "g-dice" },
  { id: "plinko", href: "plinko.html", name: "Плинко", sub: "Падение шара", cls: "g-plinko" },
  { id: "slots", href: "slots.html", name: "Слоты", sub: "Автоматы", cls: "g-slots" },
  { id: "cases", href: "cases.html", name: "Кейсы", sub: "Сюрпризы", cls: "g-cases" },
];

const stroke = (d, extra = "") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const icon = {
  menu: stroke('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  back: stroke('<path d="M15 5l-7 7 7 7"/>'),
  dots: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/></svg>',
  close: stroke('<path d="M6 6l12 12M18 6L6 18"/>'),
  plus: stroke('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.4"'),
  chevron: stroke('<path d="M9 6l6 6-6 6"/>'),
  home: stroke('<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'),
  gamepad: stroke('<path d="M6.5 8h11A4.5 4.5 0 0 1 22 12.5v1a3 3 0 0 1-5.3 1.9L15.4 14H8.6l-1.3 1.4A3 3 0 0 1 2 13.5v-1A4.5 4.5 0 0 1 6.5 8z"/><path d="M8 10.5v3M6.5 12h3"/><circle cx="16" cy="11.2" r=".6" fill="currentColor"/><circle cx="18" cy="12.8" r=".6" fill="currentColor"/>'),
  gift: stroke('<path d="M20 12v9H4v-9M2 7.5h20V12H2zM12 21V7.5M12 7.5C10 7.5 8 6.6 8 5s2.2-2.4 4 2.5c1.8-4.9 4-3.4 4-2.5s-2 2.5-4 2.5z"/>'),
  trophy: stroke('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8 21h8M10 17h4"/>'),
  history: stroke('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  user: stroke('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  sound: stroke('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6"/>'),
  refresh: stroke('<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>'),
  info: stroke('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
};

export const crown = (size = 30) => {
  const g = gid("cr");
  return `<svg width="${size}" height="${size * 0.78}" viewBox="0 0 40 31" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".55" stop-color="#f3b24d"/><stop offset="1" stop-color="#c47a1c"/></linearGradient></defs><path d="M3 9l8 7 9-13 9 13 8-7-4 19H7z" fill="url(#${g})" stroke="#a8661a" stroke-width="1.2" stroke-linejoin="round"/><circle cx="3" cy="9" r="2.4" fill="#ffe9a8" stroke="#a8661a"/><circle cx="20" cy="3" r="2.6" fill="#ffe9a8" stroke="#a8661a"/><circle cx="37" cy="9" r="2.4" fill="#ffe9a8" stroke="#a8661a"/><path d="M8 25h24" stroke="#a8661a" stroke-width="1.4" stroke-linecap="round"/></svg>`;
};

/* ───── Плитки игр (viewBox 120×90) ───── */
const rocketShape = () => `
  <path d="M-22 -6 Q-46 0 -22 6z" fill="#ffb13b"/><path d="M-22 -3.5 Q-36 0 -22 3.5z" fill="#fff3b8"/>
  <path d="M-16 -10 L-27 -23 L-3 -10z" fill="#d6304a"/><path d="M-16 10 L-27 23 L-3 10z" fill="#b01f3a"/>
  <path d="M-22 -10 H6 Q28 -8 35 0 Q28 8 6 10 H-22z" fill="#f4f5fb"/>
  <path d="M-22 4 H6 Q28 6 33 2 Q28 8 6 10 H-22z" fill="#cdd2e6"/>
  <path d="M15 -9.2 Q29 -7.4 35 0 Q29 7.4 15 9.2z" fill="#e23850"/>
  <circle cx="2" cy="0" r="5.6" fill="#25345f" stroke="#ffd989" stroke-width="1.6"/><circle cx="0.6" cy="-1.4" r="1.7" fill="#9fc3ff"/>`;

export const art = {
  crash() {
    const a = gid("a");
    return `<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><defs><linearGradient id="${a}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f7bff" stop-opacity=".55"/><stop offset="1" stop-color="#4f7bff" stop-opacity="0"/></linearGradient></defs>
      <path d="M0 80C22 78 40 68 60 58S98 32 120 22V90H0z" fill="url(#${a})"/>
      <g fill="#6b8dff" opacity=".8"><rect x="86" y="66" width="7" height="24" rx="2"/><rect x="97" y="56" width="7" height="34" rx="2"/><rect x="108" y="44" width="7" height="46" rx="2"/></g>
      <g transform="translate(62 40) rotate(-38) scale(.82)">${rocketShape()}</g></svg>`;
  },
  roulette() {
    const g = gid("g"), c = 2 * Math.PI * 25, seg = c / 18;
    return `<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#c47a1c"/></linearGradient></defs>
      <circle cx="62" cy="48" r="36" fill="#2a1208" stroke="url(#${g})" stroke-width="4.5"/>
      <circle cx="62" cy="48" r="25" fill="none" stroke="#17171f" stroke-width="15"/>
      <circle cx="62" cy="48" r="25" fill="none" stroke="#cf1f38" stroke-width="15" stroke-dasharray="${seg} ${seg}"/>
      <circle cx="62" cy="48" r="13" fill="url(#${g})"/><circle cx="62" cy="48" r="8" fill="#2a1208"/>
      <path d="M57 51l1.5-5 3.5 3 3.5-3 1.5 5z" fill="#ffd27a"/>
      <circle cx="62" cy="17.5" r="3.2" fill="#fff" stroke="#c8c8d8" stroke-width=".6"/></svg>`;
  },
  dice() {
    const die = (x, y, rot, pips, fill) => {
      const pos = { 1: [18, 18], 2: [9, 9], 3: [27, 9], 4: [9, 27], 5: [27, 27], 6: [9, 18], 7: [27, 18] };
      return `<g transform="translate(${x} ${y}) rotate(${rot} 18 18)"><rect width="36" height="36" rx="8" fill="${fill}" stroke="#ffffff55"/><rect x="2" y="2" width="32" height="14" rx="6" fill="#fff" opacity=".35"/>${pips
        .map((p) => `<circle cx="${pos[p][0]}" cy="${pos[p][1]}" r="3.4" fill="#20285a"/>`)
        .join("")}</g>`;
    };
    return `<svg class="art" viewBox="0 0 120 90" aria-hidden="true">
      ${die(16, 32, -12, [2, 1, 5], "#eef1ff")}${die(62, 24, 14, [2, 3, 1, 4, 5], "#dfe6ff")}</svg>`;
  },
  plinko() {
    const ball = (x, y, r, id) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/><circle cx="${x - r * 0.32}" cy="${y - r * 0.36}" r="${r * 0.26}" fill="#fff" opacity=".75"/>`;
    const b = gid("b");
    return `<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><defs><radialGradient id="${b}" cx=".38" cy=".34" r=".8"><stop offset="0" stop-color="#ffb3ec"/><stop offset=".55" stop-color="#e34bd0"/><stop offset="1" stop-color="#8a1c9e"/></radialGradient></defs>
      <g fill="#fff" opacity=".55"><circle cx="30" cy="22" r="2"/><circle cx="52" cy="22" r="2"/><circle cx="41" cy="40" r="2"/><circle cx="63" cy="40" r="2"/><circle cx="30" cy="58" r="2"/><circle cx="52" cy="58" r="2"/><circle cx="74" cy="58" r="2"/></g>
      ${ball(88, 24, 10, b)}${ball(56, 48, 9, b)}${ball(98, 62, 8, b)}${ball(34, 74, 7, b)}</svg>`;
  },
  slots() {
    const g = gid("s");
    return `<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#d48a24"/></linearGradient></defs>
      <rect x="18" y="12" width="84" height="70" rx="12" fill="#3a1676" stroke="url(#${g})" stroke-width="3.5"/>
      <rect x="26" y="30" width="68" height="30" rx="6" fill="#120a2c" stroke="#ffffff22"/>
      ${[0, 1, 2].map((i) => `<rect x="${29 + i * 22}" y="33" width="19" height="24" rx="4" fill="#fff"/><text x="${38.5 + i * 22}" y="52" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="21" fill="#d6203a">7</text>`).join("")}
      <rect x="40" y="16" width="40" height="9" rx="4.5" fill="url(#${g})"/>
      <circle cx="108" cy="30" r="5" fill="#e23850"/><rect x="106" y="30" width="4" height="22" rx="2" fill="#c9ccdd"/></svg>`;
  },
  cases() {
    const g = gid("c");
    return `<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd980"/><stop offset="1" stop-color="#b8661a"/></linearGradient></defs>
      <g fill="#ffd36a" stroke="#b8741a"><circle cx="30" cy="68" r="7"/><circle cx="96" cy="74" r="6"/><circle cx="84" cy="30" r="5"/></g>
      <rect x="26" y="40" width="68" height="40" rx="6" fill="#7a3d12" stroke="url(#${g})" stroke-width="3"/>
      <path d="M26 44 Q26 18 60 18 Q94 18 94 44z" fill="#9a5018" stroke="url(#${g})" stroke-width="3"/>
      <rect x="26" y="40" width="68" height="7" fill="url(#${g})"/><rect x="54" y="38" width="12" height="18" rx="3" fill="url(#${g})" stroke="#8a4d12"/>
      <circle cx="60" cy="47" r="2.5" fill="#3a1c06"/></svg>`;
  },
};

/* ───── Герой главной: горы, луна, снегопад ───── */
export const heroScene = () => {
  const s = gid("h"), m = gid("m");
  const stars = Array.from({ length: 26 }, (_, i) => {
    const x = (i * 97) % 400, y = (i * 53) % 120, r = 0.6 + ((i * 7) % 5) * 0.25;
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.35 + ((i * 3) % 6) * 0.1}"/>`;
  }).join("");
  return `<svg class="hero-bg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
    <linearGradient id="${s}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1646"/><stop offset=".55" stop-color="#6a3b9e"/><stop offset="1" stop-color="#ff9a8a"/></linearGradient>
    <radialGradient id="${m}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d8"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient></defs>
    <rect width="400" height="260" fill="url(#${s})"/>${stars}
    <circle cx="300" cy="70" r="46" fill="url(#${m})" opacity=".6"/><circle cx="300" cy="70" r="20" fill="#fff3cf"/>
    <path d="M0 190L70 120l40 40 60-80 70 100 50-50 110 90v40H0z" fill="#3b2a7a" opacity=".9"/>
    <path d="M70 120l-14 18 10-5 8 9 6-8 10 6zM170 80l-18 24 12-6 9 10 8-10 12 8z" fill="#e9e4ff" opacity=".85"/>
    <path d="M0 215L60 165l50 40 70-60 80 70 60-40 80 60v50H0z" fill="#241a56"/>
    <path d="M0 245l80-30 70 20 90-25 80 25 80-15v60H0z" fill="#150f36"/>
    <g fill="#0c0824">${[18, 46, 300, 330, 362].map((x, i) => `<path d="M${x} 250l8-${34 + i * 3} 8 ${34 + i * 3}zM${x + 2} 230l6-24 6 24z"/>`).join("")}</g></svg>`;
};

/* ───── Символы слотов (viewBox 0 0 64 64) ───── */
export const slotSymbol = (id) => {
  const g = gid("y");
  const defs = (a, b) => `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`;
  const body = {
    cherry: `${defs("#ff6a7e", "#b3122e")}<path d="M24 14c4 8 8 20 8 28M42 12c-6 8-8 20-10 30" fill="none" stroke="#3f8a3a" stroke-width="3" stroke-linecap="round"/><path d="M42 12c6-3 10 0 12 3-6 3-10 2-12-3z" fill="#52b04a"/><circle cx="24" cy="44" r="12" fill="url(#${g})"/><circle cx="42" cy="46" r="11" fill="url(#${g})"/><circle cx="20" cy="40" r="3.2" fill="#fff" opacity=".6"/><circle cx="38" cy="42" r="3" fill="#fff" opacity=".6"/>`,
    lemon: `${defs("#fff08a", "#e8b410")}<path d="M8 32c0-10 12-18 24-18s24 8 24 18-12 18-24 18S8 42 8 32z" fill="url(#${g})" stroke="#b88a08" stroke-width="2"/><path d="M52 24l6-4-2 8z" fill="#f2c316" stroke="#b88a08" stroke-width="2"/><ellipse cx="26" cy="25" rx="9" ry="4" fill="#fff" opacity=".5"/>`,
    bell: `${defs("#ffe07a", "#d98c1a")}<path d="M32 8c-3 0-5 2-5 5-8 3-11 10-11 18 0 6-3 8-5 11h42c-2-3-5-5-5-11 0-8-3-15-11-18 0-3-2-5-5-5z" fill="url(#${g})" stroke="#a8661a" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="50" r="5" fill="#c9801a" stroke="#a8661a" stroke-width="2"/><path d="M24 22c-3 3-4 7-4 12" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6" fill="none"/>`,
    bar: `${defs("#3a3f6e", "#161a38")}<rect x="6" y="18" width="52" height="28" rx="7" fill="url(#${g})" stroke="#ffd27a" stroke-width="2.5"/><text x="32" y="39.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="18" letter-spacing="1.5" fill="#ffd27a">BAR</text>`,
    gem: `${defs("#8fe3ff", "#2f6bff")}<path d="M16 12h32l10 14-26 28L6 26z" fill="url(#${g})" stroke="#1d3fa8" stroke-width="2" stroke-linejoin="round"/><path d="M6 26h52M24 12l-6 14 14 28 14-28-6-14M18 26l14 28 14-28" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.6" stroke-linejoin="round"/>`,
    seven: `${defs("#ff6a6a", "#b00f2d")}<text x="32" y="52" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="62" fill="url(#${g})" stroke="#ffd27a" stroke-width="3" paint-order="stroke">7</text>`,
  }[id];
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
};
