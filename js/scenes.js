'use strict';

(function () {
  const SVGNS = 'http://www.w3.org/2000/svg';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (id) => document.getElementById(id);
  const make = (name, attrs, parent, text) => {
    const n = document.createElementNS(SVGNS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text) n.textContent = text;
    parent.append(n);
    return n;
  };
  const say = (node, tone, lead, rest) => {
    const b = document.createElement('span');
    b.className = tone;
    b.textContent = lead;
    node.replaceChildren(b, ' ' + rest);
  };
  const watch = (node, fn, threshold) => new IntersectionObserver((es) => fn(es[es.length - 1].isIntersecting), { threshold }).observe(node);

  /* a recorded run: play, pause and scrub. show(t) draws any moment */
  function player({ stage, button, range, from, to, rate, idle, show }) {
    let t = from; let raf = 0; let last = 0; let seen = false;
    range.min = from; range.max = to;
    const label = () => { button.textContent = raf ? 'Pause' : t >= to ? 'Replay' : t > from ? 'Continue' : 'Play'; };
    function set(v) { t = Math.min(to, Math.max(from, v)); range.value = t; show(t); }
    function stop() { cancelAnimationFrame(raf); raf = 0; label(); }
    function frame(now) {
      set(t + (Math.min(250, now - last) / 1000) * rate);
      last = now;
      if (t >= to) return stop();
      raf = requestAnimationFrame(frame);
    }
    function play() { if (raf) return; if (t >= to) t = from; last = performance.now(); raf = requestAnimationFrame(frame); label(); }
    button.addEventListener('click', () => (raf ? stop() : play()));
    range.addEventListener('input', () => { stop(); set(Number(range.value)); label(); });
    watch(stage, (on) => {
      if (!on) { if (raf) stop(); return; }
      if (!seen) { seen = true; if (!still.matches) play(); }
    }, 0.4);
    set(still.matches ? idle : from);
    label();
    return { jump(v) { stop(); set(v); label(); }, restart() { stop(); set(from); play(); } };
  }

  /* ---------- ARES: recorded simulator flight ---------- */
  (function ares() {
    const svg = $('sky'); const F = DATA.flight;
    const X = (x) => 160 + x * 1.34; const Y = (y) => 243 - y * 1.34; /* metres from home, 50 m grid */
    const grid = make('g', { class: 'sky-grid' }, svg);
    for (let x = 26; x < 560; x += 67) make('path', { d: `M${x} 0V400` }, grid);
    for (let y = 42; y < 400; y += 67) make('path', { d: `M0 ${y}H560` }, grid);
    make('path', { class: 'route', d: 'M' + DATA.course.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L') }, svg);
    DATA.course.forEach(([x, y], i) => {
      make('circle', { class: 'wp', cx: X(x), cy: Y(y), r: 6 }, svg);
      make('text', { class: 'sub', x: X(x), y: Y(y) + (y < -10 ? 27 : y > 50 ? -15 : 27) }, svg, i < 4 ? 'WP' + (i + 2) : 'Home');
    });
    const rawTrail = make('path', { class: 'trail-raw' }, svg);
    const ekfTrail = make('path', { class: 'trail-ekf' }, svg);
    const link = make('line', { class: 'gps-link' }, svg);
    const plane = make('path', { class: 'plane', d: 'M20 0 4-4 0-22H-6L-4-4-14-3-18-10H-22L-20 0-22 10H-18L-14 3-4 4-6 22H0L4 4Z' }, svg);
    const gps = make('circle', { class: 'gps', r: 10 }, svg);
    make('path', { class: 'divide', d: 'M560 0V400' }, svg);
    const read = (y, name) => { make('text', { class: 'sub left', x: 584, y }, svg, name); return make('text', { class: 'big left', x: 584, y: y + 34 }, svg, ''); };
    const clock = read(62, 'Time from attack');
    const gap = read(152, 'GPS vs autopilot');
    const alarm = read(242, 'ARES');
    const key = make('g', { class: 'key' }, svg);
    make('circle', { class: 'gps', cx: 592, cy: 330, r: 7 }, key); make('text', { class: 'sub left', x: 610, y: 335 }, key, 'Reported GPS');
    make('path', { class: 'trail-ekf', d: 'M584 358H601' }, key); make('text', { class: 'sub left', x: 610, y: 363 }, key, 'Autopilot estimate');

    const path = (a, b, end) => {
      let d = ''; let p = null;
      F.forEach((r) => { if (r[0] > end) return; d += (p && Math.hypot(r[a] - p[a], r[b] - p[b]) < 30 ? 'L' : 'M') + `${X(r[a]).toFixed(1)} ${Y(r[b]).toFixed(1)}`; p = r; });
      return d;
    };
    const phone = matchMedia('(max-width: 620px)');
    const fit = () => svg.setAttribute('viewBox', phone.matches ? '0 0 560 400' : '0 0 760 400');
    phone.addEventListener('change', fit); fit();
    const rows = [...$('sky-log').querySelectorAll('button')];
    function show(t) {
      let i = 0; while (i < F.length - 2 && F[i + 1][0] <= t) i += 1;
      const a = F[i]; const b = F[i + 1]; const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
      const mix = (p, q) => (Math.hypot(b[p] - a[p], b[q] - a[q]) > 30 ? [a[p], a[q]] : [a[p] + (b[p] - a[p]) * f, a[q] + (b[q] - a[q]) * f]);
      const [ex, ey] = mix(1, 2); const [gx, gy] = mix(3, 4);
      const turn = Math.hypot(b[1] - a[1], b[2] - a[2]) > 30 ? [a[1] - F[i - 1][1], a[2] - F[i - 1][2]] : [b[1] - a[1], b[2] - a[2]];
      plane.setAttribute('transform', `translate(${X(ex)} ${Y(ey)}) rotate(${Math.atan2(-turn[1], turn[0]) * 57.2958})`);
      gps.setAttribute('cx', X(gx)); gps.setAttribute('cy', Y(gy));
      link.setAttribute('x1', X(ex)); link.setAttribute('y1', Y(ey)); link.setAttribute('x2', X(gx)); link.setAttribute('y2', Y(gy));
      ekfTrail.setAttribute('d', path(1, 2, a[0])); rawTrail.setAttribute('d', path(3, 4, a[0]));
      clock.textContent = (t < 0 ? '\u2212' : '+') + Math.abs(t).toFixed(1) + ' s';
      const dist = Math.hypot(ex - gx, ey - gy);
      gap.textContent = Math.round(dist) + ' m'; gap.classList.toggle('bad-fill', dist > 50);
      const hot = t >= 0.5;
      alarm.textContent = hot ? 'Alarm' : 'Watching'; alarm.classList.toggle('bad-fill', hot);
      const cells = $('sky-read').children;
      [clock, gap, alarm].forEach((n, k) => { cells[k].textContent = n.textContent; });
      cells[1].classList.toggle('bad', dist > 50); cells[2].classList.toggle('bad', hot);
      svg.classList.toggle('alert', t >= 0.24);
      rows.forEach((r) => r.classList.toggle('on', t >= Number(r.dataset.t)));
    }
    const p = player({ stage: svg, button: $('sky-play'), range: $('sky-range'), from: -5, to: 10, rate: 1, idle: 1, show });
    rows.forEach((r) => r.addEventListener('click', () => p.jump(Number(r.dataset.t) + 0.01)));
  })();

  /* ---------- AD pentest: the timestamped path, and what each fix closes ---------- */
  (function ad() {
    const svg = $('path'); const status = $('path-status');
    const N = { hruser: [85, 180], SQLSvc: [285, 180], SQL01: [490, 75], gMSA: [490, 285], DC01: [680, 285] };
    const E = [['hruser', 'SQLSvc', 'Kerberoast'], ['SQLSvc', 'SQL01', 'AdminTo'], ['SQLSvc', 'gMSA', 'ReadGMSAPassword'], ['gMSA', 'DC01', 'PassTheHash']];
    const edges = E.map(([a, b, name]) => {
      const [x1, y1] = N[a]; const [x2, y2] = N[b];
      const g = make('g', { class: 'hop' }, svg);
      make('line', { x1, y1, x2, y2 }, g);
      const slope = y2 === y1 ? 0 : (y2 > y1 ? 1 : -1);
      make('text', { class: 'code', x: (x1 + x2) / 2 + (slope > 0 ? 84 : slope < 0 ? -34 : 0), y: (y1 + y2) / 2 - (slope > 0 ? 18 : slope < 0 ? 24 : 14), 'text-anchor': 'middle' }, g, name);
      return g;
    });
    const label = { hruser: ['hruser', 'standard user'], SQLSvc: ['SQLSvc', 'service account'], SQL01: ['SQL01', 'local administrator'], gMSA: ['gMSA-BackupSvc$', 'managed account'], DC01: ['DC01', 'hash accepted'] };
    const hosts = {};
    for (const id in N) {
      const g = make('g', { class: 'host' + (id === 'hruser' ? ' start' : ''), transform: `translate(${N[id]})` }, svg);
      make('circle', { r: 32 }, g);
      if (id === 'SQL01' || id === 'DC01') make('path', { class: 'g', d: 'M-16-13H16V7H-16ZM-7 11H7V16H-7Z' }, g);
      else { make('circle', { class: 'g', cy: -7, r: 7.5 }, g); make('path', { class: 'g', d: 'M-14 15a14 12 0 0 1 28 0z' }, g); }
      make('text', { y: 54 }, g, label[id][0]); make('text', { y: 72, class: 'sub' }, g, label[id][1]);
      hosts[id] = g;
    }
    const rows = [...$('path-log').querySelectorAll('button')];
    const fixes = [...$('fixes').querySelectorAll('button')];
    let step = 0; let timer = 0;
    function paint() {
      const [pw, admin, gmsa] = fixes.map((b) => b.getAttribute('aria-pressed') === 'true');
      const open = [!pw, !pw && !admin, !pw && !gmsa, !pw && !gmsa];
      const reached = [step >= 3, step >= 4, step >= 5, step >= 5];
      const cut = [pw, admin, gmsa, false];
      edges.forEach((g, i) => { g.classList.toggle('seen', i === 0 ? step >= 2 : reached[i]); g.classList.toggle('live', reached[i] && open[i]); g.classList.toggle('broken', cut[i]); });
      ['SQLSvc', 'SQL01', 'gMSA', 'DC01'].forEach((id, i) => hosts[id].classList.toggle('owned', reached[i] && open[i]));
      rows.forEach((r, i) => r.classList.toggle('on', i < step));
      if (pw) say(status, 'good', 'Both routes closed.', 'The ticket can still be requested, but cracking a long random password offline is no longer practical.');
      else if (admin && gmsa) say(status, 'good', 'Both routes closed.', 'The password can still be cracked, but the account no longer leads to either target.');
      else if (admin) say(status, 'bad', 'One route still open.', 'SQL01 is safe, but SQLSvc can still read the managed account\u2019s hash.');
      else if (gmsa) say(status, 'bad', 'One route still open.', 'The managed account is safe, but SQLSvc still controls SQL01.');
      else if (step >= 5) say(status, 'bad', 'Two routes from one weak password.', 'Apply a fix to see what it closes.');
      else say(status, 'bad', 'BloodHound: path not found.', 'No direct route from hruser to SQL01 until the service account falls.');
    }
    const go = (n) => { clearInterval(timer); step = n; paint(); };
    rows.forEach((r, i) => r.addEventListener('click', () => go(i + 1)));
    fixes.forEach((b) => b.addEventListener('click', () => { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); go(5); }));
    go(still.matches ? 5 : 0);
    let seen = false;
    watch(svg, (on) => { if (!on || seen || still.matches) return; seen = true; if (step) return; timer = setInterval(() => { step += 1; paint(); if (step >= 5) clearInterval(timer); }, 1300); }, 0.5);
  })();

  /* ---------- Modbus: the two logged lab runs ---------- */
  (function modbus() {
    const svg = $('plant'); const status = $('plant-status'); const { A, B, hits } = DATA.modbus;
    const direct = make('path', { class: 'flow', d: 'M190 62H350' }, svg);
    const via = make('path', { class: 'flow off', d: 'M115 96 215 150M325 150 425 96' }, svg);
    const box = (x, y, w, name, cls = '') => {
      make('rect', { class: 'box ' + cls, x, y, width: w, height: 66, rx: 8 }, svg);
      make('text', { x: x + w / 2, y: y + 26 }, svg, name);
      return make('text', { x: x + w / 2, y: y + 49, class: 'code' }, svg, '');
    };
    const hmi = box(30, 29, 160, 'Operator sends'); const plc = box(350, 29, 160, 'Controller holds'); const evil = box(185, 150, 170, 'Attacker', 'evil');
    /* chart */
    const cx = (t) => 62 + t * 4.55; const cy = (v) => 398 - v * 0.62;
    [0, 100, 200].forEach((v) => { make('path', { class: v === 100 ? 'rimline' : 'axis', d: `M62 ${cy(v)}H513` }, svg); make('text', { class: 'sub right', x: 54, y: cy(v) + 5 }, svg, String(v)); });
    make('text', { class: 'sub left', x: 68, y: cy(100) - 8 }, svg, 'Tank top');
    const other = make('path', { class: 'trace ghost' }, svg); const line = make('path', { class: 'trace' }, svg);
    const now = make('path', { class: 'now-line' }, svg);
    /* tank */
    const base = 330; const px = 2.3;
    const water = make('rect', { class: 'water', x: 582, y: base - 100 * px, width: 126, height: 100 * px }, svg);
    make('path', { class: 'tank', d: `M580 ${base - 118 * px}V${base}H710V${base - 118 * px}` }, svg);
    make('path', { class: 'rimline', d: `M566 ${base - 100 * px}H724` }, svg);
    const label = make('text', { class: 'level', x: 645, y: 376 }, svg, '');
    make('text', { class: 'sub', x: 645, y: 398 }, svg, 'tank level');
    const modes = [$('plain'), $('tls')];
    let tls = false; let t = 0;
    const draw = (run, end) => 'M' + run.level.slice(0, end + 1).map((v, i) => `${cx(i).toFixed(1)} ${cy(v).toFixed(1)}`).join('L');
    function show(v) {
      t = Math.floor(v);
      const run = tls ? B : A; const level = run.level[t]; const before = t ? run.level[t - 1] : 50;
      const from = tls ? 34 : 33; const on = t >= from && t < from + 44; const after = t >= from + 44;
      const cmd = run.cmd[t]; const held = level > before ? 1 : 0; const count = tls ? 0 : hits.filter((h) => h <= t).length;
      hmi.textContent = cmd ? '1  open' : '0  close'; plc.textContent = held ? '1  open' : '0  close';
      evil.textContent = !on ? 'not on the path' : tls ? 'sees ciphertext' : 'rewrites 0 to 1';
      direct.classList.toggle('off', on); via.classList.toggle('off', !on); via.classList.toggle('hot', on && !tls);
      const over = level > 100;
      water.style.transform = `scaleY(${Math.min(level, 100) / 100})`;
      [water, label, line].forEach((n) => n.classList.toggle('over', over));
      label.textContent = level; line.setAttribute('d', draw(run, t)); other.setAttribute('d', draw(tls ? A : B, 99));
      now.setAttribute('d', `M${cx(t)} ${cy(240)}V${cy(0)}`);
      if (!on && !after) say(status, 'good', 'Normal operation.', 'The valve opens and closes, and the level stays between 50 and 58.');
      else if (tls) say(status, 'good', '0 commands rewritten.', on ? 'The attacker is still on the path: 132 packets with data crossed its interface, all encrypted.' : 'The level never left 50 to 58. The ARP poisoning itself still worked, so layer 2 needs its own defence.');
      else if (on) say(status, 'bad', `${count} of 11 commands rewritten.`, over ? 'The tank is past its limit, and every close command still arrives as open.' : 'Every close command arrives at the controller as open.');
      else say(status, 'bad', 'The attack has stopped, the damage has not.', 'The level stays between 226 and 234, because normal control only holds it steady.');
    }
    const p = player({ stage: svg, button: $('plant-play'), range: $('plant-range'), from: 20, to: 99, rate: 7, idle: 75, show });
    modes.forEach((b, i) => b.addEventListener('click', () => {
      tls = i === 1; modes.forEach((m, k) => m.setAttribute('aria-pressed', String(k === i)));
      if (still.matches) p.jump(75); else p.restart();
    }));
  })();
})();
