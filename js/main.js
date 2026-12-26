'use strict';

/* ---------- theme ---------- */
const root = document.documentElement;
const themeBtn = document.getElementById('theme');
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : prefersDark.matches);
const labelTheme = () => { 
  themeBtn.textContent = isDark() ? 'Light' : 'Dark';
  themeBtn.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode');
 };
themeBtn.hidden = false;
labelTheme();
prefersDark.addEventListener('change', labelTheme);
themeBtn.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* storage blocked */ }
  labelTheme();
});

/* ---------- project data for the map ----------
   at: position on wide screens, sm: position on phones */
const PROJECTS = [
  { id: 'ares', name: 'ARES', kind: 'analysis', edge: 'CoLeads', big: true, at: [95, 220], sm: [55, 225],
    role: 'Co-lead, graduation project', result: 'Flagged a simulated GPS spoof 3.5 s before the autopilot accepted it.' },
  { id: 'ad-pentest', name: 'AD Pentest', kind: 'offense', edge: 'TeamLead', big: true, at: [205, 85], sm: [80, 90],
    role: 'Team lead', result: 'One standard user to local admin on a server, with no CVE exploited.' },
  { id: 'modbus', name: 'Modbus MitM', kind: 'offense', edge: 'TeamLead', big: true, at: [570, 80], sm: [320, 90],
    role: 'Team lead', result: 'Overflowed a simulated water tank. Under mutual TLS, 0 commands were rewritten.' },
  { id: 'zk-delivery', name: 'ZK Delivery', kind: 'crypto', edge: 'BuiltSolo', big: true, at: [665, 215], sm: [338, 225],
    role: 'Sole developer', result: 'Only the buyer can confirm delivery, proven in zero knowledge.' },
  { id: 'exploit-kit', name: 'Exploit Kit', kind: 'analysis', edge: 'Deobfuscated', at: [125, 355], sm: [70, 365],
    role: 'De-obfuscation and shellcode', result: 'Unpacks malicious JavaScript without running the full sample.' },
  { id: 'http-lab', name: 'HTTP Lab', kind: 'offense', edge: 'BuiltSolo', at: [390, 45], sm: [200, 50],
    role: 'Sole developer', result: 'Recovers credentials hidden six different ways, and detects all of them.' },
  { id: 'pari', name: 'Crypto Suite', kind: 'crypto', edge: 'BuiltSolo', at: [645, 345], sm: [332, 365],
    role: 'Sole developer', result: 'Proved that an assigned signature scheme leaks its secret key.' },
  { id: 'forensics', name: 'Disk Forensics', kind: 'analysis', edge: 'WorkedSolo', at: [280, 425], sm: [85, 495],
    role: 'Solo', result: 'Recovered deleted files and rebuilt a timeline from a NIST disk image.' },
  { id: 'escape-room', name: 'Escape Room', kind: 'build', edge: 'TeamLead', at: [470, 425], sm: [205, 445],
    role: 'Team lead', result: 'A browser game that teaches security through 13 puzzles.' },
  { id: 'grades', name: 'Grade Predictor', kind: 'build', edge: 'MemberOf', at: [635, 428], sm: [320, 495],
    role: 'Team member', result: '40.6% accuracy across 13 grades, against a 14.1% baseline.' },
];

/* where each project sits when the map is sorted by role: [wide, phone] */
const BY_ROLE = {
  'ares': [[75, 240], [55, 190]],
  'ad-pentest': [[215, 240], [150, 190]],
  'modbus': [[75, 375], [250, 190]],
  'escape-room': [[215, 375], [345, 190]],
  'zk-delivery': [[345, 240], [55, 330]],
  'http-lab': [[470, 240], [150, 330]],
  'pari': [[345, 375], [250, 330]],
  'forensics': [[470, 375], [345, 330]],
  'exploit-kit': [[645, 240], [130, 470]],
  'grades': [[645, 375], [270, 470]],
};

/* ---------- project panels: every project has its own link, e.g. /#modbus ---------- */
const dialogs = [...document.querySelectorAll('dialog')];
let swapping = false;

dialogs.forEach((dialog, i) => {
  const next = dialogs[(i + 1) % dialogs.length];
  const bar = document.createElement('div');
  bar.className = 'bar';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.addEventListener('click', () => dialog.close());
  const link = document.createElement('a');
  link.href = '#' + next.id;
  link.textContent = 'Next: ' + next.querySelector('h2').textContent;
  bar.append(close, link);
  dialog.prepend(bar);
  dialog.addEventListener('click', (e) => { if (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (!swapping && location.hash === '#' + dialog.id) history.replaceState(null, '', location.pathname + location.search);
  });
});

function syncPanel() {
  const target = dialogs.find((d) => '#' + d.id === location.hash);
  swapping = true;
  dialogs.forEach((d) => { if (d.open && d !== target) d.close(); });
  if (target && !target.open) { target.showModal(); target.scrollTop = 0; }
  // close events fire asynchronously, so release the flag after them
  setTimeout(() => { swapping = false; }, 0);
}
addEventListener('hashchange', syncPanel);

/* ---------- project map ---------- */
const NS = 'http://www.w3.org/2000/svg';
const svg = document.getElementById('graph');
const caption = document.getElementById('caption');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 620px)');

function el(name, attrs, parent) {
  const node = document.createElementNS(NS, name);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (parent) parent.append(node);
  return node;
}

document.getElementById('map').hidden = false;
root.classList.add('has-map');
const defs = el('defs', {}, svg);
el('circle', { r: 46 }, el('clipPath', { id: 'round' }, defs));
const edgeLayer = el('g', {}, svg);
const nodeLayer = el('g', {}, svg);

const nodes = PROJECTS.map((p) => {
  const r = p.big ? 27 : 20;
  const edge = el('g', { class: 'edge', 'data-kind': p.kind }, edgeLayer);
  const line = el('line', {}, edge);
  const label = el('text', {}, edge);
  label.textContent = p.edge;
  const g = el('a', { class: 'node', href: '#' + p.id, 'data-kind': p.kind, 'aria-label': `${p.name}. ${p.role}. ${p.result}` }, nodeLayer);
  el('circle', { r }, g);
  el('circle', { r: r + 6, class: 'ring' }, g);
  el('text', { y: r + 20 }, g).textContent = p.name;
  return { p, g, edge, line, label, x: 0, y: 0, vx: 0, vy: 0 };
});

const me = { g: el('g', { class: 'node me' }, nodeLayer), x: 0, y: 0, vx: 0, vy: 0 };
el('image', { href: 'img/saif.webp', x: -46, y: -46, width: 92, height: 92, 'clip-path': 'url(#round)' }, me.g);
el('circle', { r: 47, class: 'rim' }, me.g);
const all = [me, ...nodes];
const heads = [['Lead roles', [145, 165], [200, 128]], ['Built solo', [407, 165], [200, 268]], ['Team member', [645, 165], [200, 408]]].map(([text, wide, phone]) => {
  const t = el('text', { class: 'head' }, svg);
  t.textContent = text;
  return { t, wide, phone };
});
const byRole = document.getElementById('byrole');
let sorted = false;
byRole.addEventListener('click', () => {
  sorted = !sorted;
  byRole.setAttribute('aria-pressed', String(sorted));
  setHomes();
  settle();
});

let dragged = null;
let frame = 0;

function setHomes() {
  const small = narrow.matches;
  svg.classList.toggle('small', small);
  svg.setAttribute('viewBox', small ? '0 0 400 545' : '0 0 760 485');
  svg.classList.toggle('sorted', sorted);
  heads.forEach((h) => { const [x, y] = small ? h.phone : h.wide; h.t.setAttribute('x', x); h.t.setAttribute('y', y); });
  [me.hx, me.hy] = sorted ? (small ? [200, 55] : [380, 66]) : small ? [200, 240] : [380, 232];
  nodes.forEach((n) => { [n.hx, n.hy] = sorted ? BY_ROLE[n.p.id][small ? 1 : 0] : small ? n.p.sm : n.p.at; });
}

function draw() {
  all.forEach((n) => n.g.setAttribute('transform', `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`));
  nodes.forEach((n) => {
    n.line.setAttribute('x1', me.x); n.line.setAttribute('y1', me.y);
    n.line.setAttribute('x2', n.x); n.line.setAttribute('y2', n.y);
    n.label.setAttribute('x', me.x + (n.x - me.x) * 0.56);
    n.label.setAttribute('y', me.y + (n.y - me.y) * 0.56 + 4);
  });
}

let lastFrame = 0;

/* fixed 60 Hz steps, so the motion takes the same time on any screen */
function tick(now) {
  const steps = Math.min(30, Math.max(1, Math.round((now - lastFrame) / 16.7)));
  lastFrame = now;
  let energy = 0;
  for (let i = 0; i < steps; i += 1) energy = step();
  draw();
  frame = dragged || energy > 0.05 ? requestAnimationFrame(tick) : 0;
}

function step() {
  let energy = 0;
  const pullX = dragged ? dragged.x - dragged.hx : 0;
  const pullY = dragged ? dragged.y - dragged.hy : 0;
  all.forEach((n) => {
    if (n === dragged) return;
    // moving the centre drags every project along; moving a project only tugs
    const follow = dragged === me ? 0.45 : n === me ? 0.18 : 0.05;
    n.vx = (n.vx + (n.hx + pullX * follow - n.x) * 0.04) * 0.75;
    n.vy = (n.vy + (n.hy + pullY * follow - n.y) * 0.04) * 0.75;
    n.x += n.vx; n.y += n.vy;
    energy += Math.abs(n.vx) + Math.abs(n.vy);
  });
  return energy;
}

function settle() {
  if (calm.matches && !dragged) {
    all.forEach((n) => { n.x = n.hx; n.y = n.hy; n.vx = n.vy = 0; });
    draw();
  } else if (!frame) {
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

function describe(p) {
  nodes.forEach((n) => { const on = n.p === p; n.g.classList.toggle('on', on); n.edge.classList.toggle('on', on); });
  caption.href = '#' + p.id;
  caption.querySelector('strong').textContent = p.name;
  caption.querySelector('.role').textContent = p.role;
  caption.querySelector('.result').textContent = p.result;
}

function toSvg(e) {
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
}

all.forEach((n) => {
  let start = null;
  let moved = false;
  n.g.addEventListener('dragstart', (e) => e.preventDefault());
  n.g.addEventListener('pointerdown', (e) => {
    moved = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return; // touch keeps scrolling the page
    start = { x: e.clientX, y: e.clientY };
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
      moved = true;
      dragged = n;
      const box = svg.viewBox.baseVal;
      const at = toSvg(ev);
      n.x = Math.min(box.width - 30, Math.max(30, at.x));
      n.y = Math.min(box.height - 45, Math.max(30, at.y));
      settle();
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      dragged = null;
      settle();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  });
  n.g.addEventListener('click', (e) => { if (moved) { e.preventDefault(); moved = false; } });
  if (n.p) {
    n.g.addEventListener('pointerenter', () => { if (!dragged) describe(n.p); });
    n.g.addEventListener('focus', () => describe(n.p));
  }
});

const filters = [...document.querySelectorAll('.filters [data-kind]')];
filters.forEach((btn) => btn.addEventListener('click', () => {
  const on = btn.getAttribute('aria-pressed') !== 'true';
  filters.forEach((b) => b.setAttribute('aria-pressed', String(on && b === btn)));
  nodes.forEach((n) => {
    const dim = on && n.p.kind !== btn.dataset.kind;
    n.g.classList.toggle('dim', dim);
    n.edge.classList.toggle('dim', dim);
  });
  if (on) describe(PROJECTS.find((p) => p.kind === btn.dataset.kind));
}));

setHomes();
all.forEach((n) => { n.x = me.hx; n.y = me.hy; });
if (document.hidden) all.forEach((n) => { n.x = n.hx; n.y = n.hy; });
draw();
settle();
describe(PROJECTS[0]);
narrow.addEventListener('change', () => { setHomes(); settle(); });
syncPanel();

/* ---------- menu: mark the section on screen ---------- */
const stops = [...document.querySelectorAll('.top nav a')].map((a) => ({ a, target: document.querySelector(a.hash) }));
function markStop() {
  const line = innerHeight * 0.4;
  const passed = stops.filter((s) => s.target.getBoundingClientRect().top <= line);
  let current = passed.sort((x, y) => y.target.getBoundingClientRect().top - x.target.getBoundingClientRect().top)[0];
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 4) current = stops[stops.length - 1];
  stops.forEach((s) => (s === current ? s.a.setAttribute('aria-current', 'true') : s.a.removeAttribute('aria-current')));
}
addEventListener('scroll', markStop, { passive: true });
markStop();

/* ---------- email: copy the address too, because mailto does nothing without a mail app ---------- */
document.querySelectorAll('.copy').forEach((node) => {
  const text = node.textContent;
  let timer = 0;
  node.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('saifgebril1111@gmail.com');
      node.textContent = 'Address copied';
    } catch (e) {
      location.hash = 'contact';
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => { node.textContent = text; }, 2200);
  });
});
