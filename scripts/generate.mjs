// Draws every image on the profile as SVG. No dependencies: `node scripts/generate.mjs`
// GitHub shows these as plain images, so there are no scripts or web fonts inside them:
// animation is CSS, and text is drawn from the DotGothic16 outlines in glyphs.json
// (letter shapes from the DotGothic16 font, SIL Open Font License, see OFL.txt).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const USER = process.env.PROFILE_USER || 'Devansh1623';
const OUT = process.env.OUT || 'dist';
const here = (f) => new URL(f, import.meta.url);
const GLYPHS = JSON.parse(readFileSync(here('./glyphs.json')));
const PROJECTS = JSON.parse(readFileSync(here('./projects.json')));
const now = process.env.NOW ? new Date(process.env.NOW) : new Date();

// ---------- data ----------
async function api(path, body) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    // on your own machine, borrow the GitHub CLI's sign-in
    const args = ['api', path];
    if (body) args.push('-f', `query=${body.query}`);
    return JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }));
  }
  const res = await fetch(`https://api.github.com/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, 'user-agent': 'profile-generator' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

const query = `{ user(login: "${USER}") { contributionsCollection { contributionCalendar {
  totalContributions weeks { contributionDays { contributionCount date } } } } } }`;
const calendar = (await api('graphql', { query })).data.user.contributionsCollection.contributionCalendar;
const repos = (await api(`users/${USER}/repos?sort=pushed&per_page=30`))
  .filter((r) => !r.fork && !r.private && r.name !== USER)
  .slice(0, 5);

const statePath = `${OUT}/state.json`;
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath)) : { fed: 0 };

// ---------- time and season in Japan ----------
const japan = new Date(now.getTime() + 9 * 3600e3);
const hour = japan.getUTCHours();
const month = japan.getUTCMonth() + 1;
const phase = hour >= 5 && hour < 7 ? 'dawn' : hour >= 7 && hour < 17 ? 'day' : hour >= 17 && hour < 19 ? 'dusk' : 'night';
const season = month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';

const SKY = {
  dawn: { bands: ['#4a4f8c', '#7a6aa6', '#c68aa0', '#f3b08f', '#ffd9a8'], cloud: '#ffd9d0', fuji: '#5d5a8a', snow: '#ffe4dc', shade: 0.12 },
  day: { bands: ['#3487d8', '#4fa0e2', '#6fb8ea', '#97d2ee', '#c8ecee'], cloud: '#fffdf4', fuji: '#53698f', snow: '#f7f8fc', shade: 0 },
  dusk: { bands: ['#4b3f7a', '#8a5388', '#c8657a', '#f08a5d', '#ffb96e'], cloud: '#ffc0a8', fuji: '#4a3f6b', snow: '#ffd0c0', shade: 0.18 },
  night: { bands: ['#070b22', '#0b1232', '#111b45', '#1a265a', '#2a3470'], cloud: '#3d477a', fuji: '#202a52', snow: '#aebbe8', shade: 0.42 },
}[phase];
const LAND = {
  spring: { ground: '#94b257', dark: '#6f9d45', tree: '#f4a4ba', fall: '#ffc4d4' },
  summer: { ground: '#78ad4c', dark: '#579038', tree: '#3f8a3a', fall: '#fff29a' },
  autumn: { ground: '#b3a052', dark: '#8c7a3a', tree: '#d9582b', fall: '#e8772e' },
  winter: { ground: '#dfe8ee', dark: '#b9c8d4', tree: '#5d7a68', fall: '#ffffff' },
}[season];

// ---------- drawing ----------
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// repeatable "randomness", so an unchanged day draws the same picture
const noise = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const measure = (s, size) => [...s].reduce((w, c) => w + (GLYPHS[c] ?? GLYPHS['?'])[0], 0) * size / 16;
function text(str, x, y, size, fill, anchor = 'start') {
  const width = measure(str, size);
  if (anchor === 'middle') x -= width / 2;
  if (anchor === 'end') x -= width;
  let at = 0, d = '';
  for (const c of str) {
    const [advance, path] = GLYPHS[c] ?? GLYPHS['?'];
    if (path) d += `<path transform="translate(${at},0)" d="${path}"/>`;
    at += advance;
  }
  return `<g fill="${fill}" transform="translate(${x.toFixed(1)},${y}) scale(${size / 16})">${d}</g>`;
}
const svg = (w, h, label, body, style = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges"><title>${esc(label)}</title>${style && `<style>${style}</style>`}${body}</svg>\n`;

// sprites drawn from rows of characters
function sprite(rows, colors, x, y, px) {
  let out = '';
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length;) {
      let n = 1;
      while (row[i + n] === row[i]) n++;
      if (colors[row[i]]) out += rect(x + i * px, y + j * px, n * px, px, colors[row[i]]);
      i += n;
    }
  });
  return out;
}
const PANDA = [
  '.kk....kk.',
  'kkkwwwwkkk',
  '.wwwwwwww.',
  '.wkkwwkkw.',
  '.wkkwwkkw.',
  '.wwwkkwww.',
  '..wwwwww..',
];
const cloud = (x, y, s, fill) => [[0, 3, 26, 3], [4, 1, 10, 2], [11, -1, 9, 4], [18, 2, 5, 2], [2, 6, 20, 1]]
  .map(([a, b, w, h]) => rect(x + a * s, y + b * s, w * s, h * s, fill)).join('');

function train(y, cars = 3) {
  const carW = 148;
  let out = '';
  for (let c = 0; c < cars; c++) {
    const x = c * (carW + 8);
    const nose = c === 0;
    out += rect(x + (nose ? 16 : 0), y, carW - (nose ? 16 : 0), 8, '#6d7478');
    out += rect(x + (nose ? 8 : 0), y + 8, carW - (nose ? 8 : 0), 40, '#efe8d2');
    if (nose) out += rect(x, y + 24, 8, 24, '#efe8d2') + rect(x, y + 36, 8, 8, '#fff6c2');
    for (let w = 0; w < 4; w++) {
      const wx = x + 16 + w * 32;
      out += rect(wx, y + 12, 24, 20, '#ffdf9a');
      if (c === 1 && w === 1) out += sprite(PANDA, { k: '#26232a', w: '#f4f1e8' }, wx + 2, y + 18, 2);
    }
    out += rect(x, y + 36, carW, 6, '#b4371f');
    for (const wheel of [16, 36, 96, 116]) out += rect(x + wheel, y + 48, 16, 8, '#2b2d31');
    if (c) out += rect(x - 8, y + 32, 8, 4, '#2b2d31');
  }
  return { body: out, width: cars * (carW + 8) };
}
const loop = (width, total, seconds) =>
  `.train{animation:run ${seconds}s linear infinite}@keyframes run{from{transform:translateX(${total}px)}to{transform:translateX(${-width}px)}}`;

// ---------- banner ----------
function banner() {
  const W = 840, H = 320;
  let b = '';
  SKY.bands.forEach((c, i) => { b += rect(0, i * 44, W, 44, c); });
  if (phase === 'night') {
    for (let i = 0; i < 46; i++) b += rect(Math.floor(noise(i) * 209) * 4, Math.floor(noise(i + 99) * 40) * 4, 4, 4, '#cdd6ff', i % 3 ? '' : ' class="star"');
    b += rect(724, 36, 32, 40, '#f2efd8') + rect(720, 40, 40, 32, '#f2efd8');
  } else {
    const sun = phase === 'day' ? '#fff3b0' : '#ff9a52';
    const sy = phase === 'day' ? 36 : 128;
    b += rect(724, sy, 32, 40, sun) + rect(720, sy + 4, 40, 32, sun);
  }
  b += cloud(56, 112, 5, SKY.cloud) + cloud(600, 92, 4, SKY.cloud) + cloud(330, 150, 3, SKY.cloud);
  // Mt Fuji, a stair of rows
  for (let i = 0; i < 26; i++) {
    const w = 56 + i * 15 + (i > 16 ? (i - 16) * 10 : 0);
    const y = 112 + i * 4;
    b += rect(Math.round((560 - w / 2) / 4) * 4, y, Math.round(w / 4) * 4, 4, i < 8 ? SKY.snow : SKY.fuji);
    if (i === 8) for (let k = 0; k < 6; k++) b += rect(Math.round((560 - w / 2 + 14 + k * 28) / 4) * 4, y, 12, 8 + (k % 2) * 8, SKY.snow);
  }
  b += rect(0, 216, W, 8, SKY.bands[2]) + rect(0, 224, W, 96, LAND.ground);
  // trees behind the line
  for (let i = 0; i < 22; i++) {
    const x = Math.floor((noise(i + 7) * 820) / 4) * 4;
    if (x > 420 && x < 700 && i % 2) continue;
    b += rect(x + 8, 224, 4, 16, '#5a4035') + rect(x, 208, 20, 16, LAND.tree) + rect(x + 4, 200, 12, 8, LAND.tree);
  }
  b += rect(0, 264, W, 12, '#8b8781');
  for (let x = 0; x < W; x += 16) b += rect(x, 268, 8, 8, '#5b4a3c');
  b += rect(0, 264, W, 4, '#c2c6c9');
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(noise(i + 3) * 208) * 4, y = 280 + Math.floor(noise(i + 41) * 9) * 4;
    b += rect(x, y, 4, 8, LAND.dark);
    if (i % 4 === 0 && season !== 'winter') b += rect(x, y - 4, 4, 4, ['#fff6d8', '#ffd34e', '#f0839d'][i % 3]);
  }
  const t = train(208);
  b += `<g class="train">${t.body}</g>`;
  if (SKY.shade) b += rect(0, 200, W, 120, '#0b1030', ` opacity="${SKY.shade / 2}"`);
  // snow, petals, leaves or fireflies
  for (let i = 0; i < 28; i++) {
    const x = Math.floor(noise(i + 500) * 208) * 4;
    b += rect(x, 0, 4, 4, LAND.fall, ` class="fall" style="animation-delay:-${(noise(i + 900) * 9).toFixed(1)}s;animation-duration:${(6 + noise(i) * 5).toFixed(1)}s"`);
  }
  b += text('DEVANSH GERIA', 28, 52, 40, '#06102c') + text('DEVANSH GERIA', 26, 50, 40, '#ffffff');
  b += text('FULL STACK DEVELOPER · AI', 28, 76, 16, '#06102c') + text('FULL STACK DEVELOPER · AI', 27, 75, 16, '#ffe9a8');
  // station sign: who is on board
  b += rect(644, 284, 184, 28, '#0a0806') + text(`PANDA FED: ${state.fed}`, 736, 303, 14, '#ff9a2e', 'middle');
  const when = `${phase.toUpperCase()} · ${season.toUpperCase()} IN JAPAN`;
  b += rect(12, 284, measure(when, 14) + 20, 28, '#0a0806') + text(when, 22, 303, 14, '#ff9a2e');
  const style = `${loop(t.width, W, 13)}
.fall{animation:fall 8s linear infinite}@keyframes fall{from{transform:translate(0,-8px)}to{transform:translate(-40px,300px)}}
.star{animation:blink 2.4s steps(2) infinite}@keyframes blink{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.fall,.star{animation:none}.fall{display:none}}`;
  return svg(W, H, `Devansh Geria, full stack developer and AI. A pixel train passes Mt Fuji. It is ${phase} and ${season} in Japan. The panda has been fed ${state.fed} times.`, b, style);
}

// ---------- contribution railway ----------
function railway() {
  const W = 840, H = 240, base = 188;
  const weeks = calendar.weeks.slice(-52).map((w) => ({
    n: w.contributionDays.reduce((s, d) => s + d.contributionCount, 0),
    date: new Date(w.contributionDays[0].date),
  }));
  const max = Math.max(1, ...weeks.map((w) => w.n));
  let b = rect(0, 0, W, H, '#0b1232') + rect(0, 40, W, base - 40, '#1a265a');
  for (let i = 0; i < 30; i++) b += rect(Math.floor(noise(i + 60) * 209) * 4, 44 + Math.floor(noise(i + 61) * 14) * 4, 4, 4, '#8f9ad0');
  const step = 16, left = 4;
  let month = -1;
  weeks.forEach((w, i) => {
    const x = left + i * step, share = w.n / max;
    if (!w.n) b += rect(x + 2, base - 8, 12, 8, '#3c5a3a') + rect(x + 4, base - 12, 4, 4, '#6f9d45'); // rice field
    else if (share < 0.25) { // bamboo
      const h = 16 + Math.round(share * 120 / 4) * 4;
      b += rect(x + 2, base - h, 4, h, '#5fa03c') + rect(x + 10, base - h + 8, 4, h - 8, '#7fae45') + rect(x, base - h - 4, 8, 4, '#7fae45') + rect(x + 8, base - h + 4, 8, 4, '#5fa03c');
    } else { // tower: a busier week is taller
      const h = 24 + Math.round(share * 100 / 4) * 4;
      b += rect(x + 2, base - h, 12, h, share > 0.66 ? '#e1542c' : '#53698f');
      for (let y = base - h + 6; y < base - 8; y += 10) b += rect(x + 5, y, 6, 4, '#ffdf9a');
    }
    const m = w.date.getUTCMonth();
    if (m !== month && i < 50) {
      if (month !== -1) b += text(w.date.toLocaleString('en', { month: 'short', timeZone: 'UTC' }).toUpperCase(), x, 228, 12, '#8f9ad0');
      month = m;
    }
  });
  b += rect(0, base, W, 4, '#c2c6c9') + rect(0, base + 4, W, 8, '#5b4a3c');
  const t = train(0, 2);
  b += `<g transform="translate(0,${base - 28})"><g transform="scale(.5)"><g class="train">${t.body}</g></g></g>`;
  b += text('CONTRIBUTION RAILWAY', 14, 28, 18, '#ffffff');
  b += text(`${calendar.totalContributions} IN THE LAST YEAR`, W - 14, 28, 16, '#ff9a2e', 'end');
  b += text('TOWER = BUSY WEEK   BAMBOO = SOME   RICE FIELD = REST', 14, 208, 11, '#8f9ad0');
  return svg(W, H, `${calendar.totalContributions} contributions in the last year, drawn as a landscape with one column per week`, b, loop(t.width, W * 2, 16));
}

// ---------- departure board ----------
function board() {
  const W = 840, H = 84 + Math.max(1, repos.length) * 36;
  const amber = '#ff9a2e', dim = '#a5672a';
  let b = rect(0, 0, W, H, '#3a3128') + rect(4, 4, W - 8, H - 8, '#0a0806');
  b += text('発  DEPARTURES'.replace('発', '次は'), 24, 36, 20, amber);
  b += text('LATEST WORK', W - 24, 36, 16, dim, 'end');
  b += text('LAST PUSH', 24, 62, 12, dim) + text('LINE', 190, 62, 12, dim) + text('LANGUAGE', W - 24, 62, 12, dim, 'end');
  b += rect(16, 70, W - 32, 2, '#3a2a12');
  const said = repos.map((r, i) => {
    const days = Math.max(0, Math.floor((now - new Date(r.pushed_at)) / 86400e3));
    const ago = days === 0 ? 'TODAY' : days === 1 ? '1 DAY AGO' : days < 60 ? `${days} DAYS AGO` : `${Math.floor(days / 30)} MONTHS AGO`;
    let name = r.name.toUpperCase().replace(/-S-/g, "'S ").replace(/[-_]+/g, ' ');
    if (name.length > 34) name = `${name.slice(0, 33)}…`.replace('…', '..');
    const y = 98 + i * 36;
    b += text(ago, 24, y, 16, i ? dim : amber) + text(name, 190, y, 18, amber) + text((r.language ?? '-').toUpperCase(), W - 24, y, 14, dim, 'end');
    return `${r.name}, pushed ${ago.toLowerCase()}`;
  });
  return svg(W, H, `Latest work: ${said.join('; ')}`, b);
}

// ---------- project tickets ----------
function ticket(p, i) {
  const W = 410, H = 140;
  let b = rect(0, 0, W, H, '#c9a46a') + rect(4, 4, W - 8, H - 8, '#f3ead2') + rect(4, 4, W - 8, 26, '#2f6b4f');
  b += text(`STOP ${i + 1} · ${p.station}`, 16, 23, 14, '#ffffff') + text(p.ja, W - 16, 23, 15, '#ffffff', 'end');
  b += text(p.name, 16, 62, 24, '#1d2340');
  b += text(p.line, 16, 88, 15, '#4a4636');
  b += text(p.tag.toUpperCase(), 16, 122, 12, '#8a5a3b');
  b += text('BOARD ▶'.replace(' ▶', ' >>'), W - 16, 122, 14, '#b4371f', 'end');
  for (let y = 40; y < H - 12; y += 10) b += rect(W - 92, y, 3, 5, '#c9a46a');
  return svg(W, H, `${p.name}: ${p.line}`, b);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/banner.svg`, banner());
writeFileSync(`${OUT}/railway.svg`, railway());
writeFileSync(`${OUT}/board.svg`, board());
PROJECTS.forEach((p, i) => writeFileSync(`${OUT}/ticket-${p.id}.svg`, ticket(p, i)));
writeFileSync(statePath, JSON.stringify(state));
console.log(`drawn: ${phase}, ${season}; ${calendar.totalContributions} contributions; ${repos.length} repos; fed ${state.fed}`);
