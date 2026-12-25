// The page's own movement: the honeycomb, the name, and the devices that turn towards the visitor.
import { Field, party } from './field.js?v=4';
import './drill.js?v=4';
import './map.js?v=4';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;
const lerp = (a, b, t) => a + (b - a) * t;

/* The honeycomb, and the live island that sends its colours through it. */
const hero = document.querySelector('.hero');
const sky = new Field(hero, ['#1f5eff', '#7c3aed', '#19c6d1', '#ff5a8a']);
new Field(document.querySelector('.end'), ['#ffffff', '#8fb0ff', '#c4b0ff'], '#ffffff');
const middle = () => { const [b, h] = [document.getElementById('board').getBoundingClientRect(), sky.canvas.getBoundingClientRect()]; return [b.left + b.width / 2 - h.left, b.top + b.height / 2 - h.top]; };
document.addEventListener('island', ({ detail: { color, power } }) => sky.ring(...middle(), color, power, 900));
document.addEventListener('island-won', ({ detail: { color, called } }) => {
  const at = middle();
  sky.ring(...at, color, 1, 1300);
  const b = document.getElementById('board').getBoundingClientRect();
  if (called) party(b.left + b.width / 2, b.top + b.height / 2, ['#ff5a5f', '#ffb400', '#a06bff', '#1f5eff', '#19c6d1']);
});

/* The name: letters get lighter and rise near the pointer, and a wave runs through them now and then. */
if (!still) {
  const h1 = hero.querySelector('h1');
  const name = h1.textContent;
  const show = document.createElement('span');
  show.setAttribute('aria-hidden', 'true');
  show.className = 'name-live';
  const letters = [];
  for (const word of name.split(' ')) {
    const w = document.createElement('span');
    for (const c of word) {
      const l = Object.assign(document.createElement('span'), { textContent: c });
      letters.push({ el: l, now: 1, at: null });
      w.append(l);
    }
    show.append(show.childNodes.length ? ' ' : '', w);
  }
  h1.replaceChildren(Object.assign(document.createElement('span'), { className: 'vh', textContent: name }), show);

  let pointer = null, wave = -3, running = false, seen = true;
  const place = () => letters.forEach((l) => { const b = l.el.getBoundingClientRect(); l.at = { x: b.left + b.width / 2 + scrollX, y: b.top + b.height / 2 + scrollY }; });
  const dress = (l) => {
    l.el.style.fontWeight = Math.round(800 - 560 * l.now);
    l.el.style.transform = `translateY(${(-0.09 * l.now).toFixed(4)}em)`;
    l.el.style.color = l.now > 0.01 ? `color-mix(in oklab,var(--accent) ${Math.round(l.now * 100)}%,var(--text))` : '';
  };
  const frame = () => {
    let live = false;
    wave += 0.13;
    letters.forEach((l, i) => {
      let to = Math.exp(-(((i - wave) / 1.5) ** 2));
      if (pointer && l.at) to = Math.max(to, Math.exp(-((Math.hypot(l.at.x - pointer.x, (l.at.y - pointer.y) * 1.2) / 95) ** 2)));
      l.now = lerp(l.now, to, 0.16);
      if (Math.abs(l.now) > 0.004) live = true;
      dress(l);
    });
    if ((live || pointer || wave < letters.length + 3) && seen) requestAnimationFrame(frame);
    else { running = false; letters.forEach((l) => { l.now = 0; dress(l); }); }
  };
  const wake = () => { if (!running && seen) { running = true; requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(h1);
  const settle = () => { if (!pointer) setTimeout(place, 1600); };
  document.fonts?.ready.then(settle);
  addEventListener('resize', settle);
  hero.addEventListener('pointermove', (e) => { pointer = { x: e.pageX, y: e.pageY }; if (!letters[0].at) place(); wake(); });
  for (const end of ['pointerleave', 'pointerup', 'pointercancel']) hero.addEventListener(end, (e) => { if (end === 'pointerleave' || e.pointerType !== 'mouse') pointer = null; });
  setInterval(() => { if (!pointer && seen && !document.hidden) { wave = -3; wake(); } }, 6500);
  wake();
}

/* The laptops and phones turn towards the pointer. On a phone they turn with the scroll, and with the phone itself where it says how it is held. */
if (!still) {
  const pics = [...document.querySelectorAll('.band .pic')].map((pic) => ({ pic, body: pic.firstElementChild, x: 0, y: 0, tx: 0, ty: 0, near: false }));
  const held = { x: 0, y: 0, from: null };
  let running = false;
  const frame = () => {
    let live = false;
    for (const p of pics) {
      if (!p.near) continue;
      p.x = lerp(p.x, p.tx + held.x, 0.12);
      p.y = lerp(p.y, p.ty + held.y, 0.12);
      if (Math.abs(p.tx + held.x - p.x) + Math.abs(p.ty + held.y - p.y) > 0.02) live = true;
      p.body.style.setProperty('--rx', `${p.x.toFixed(2)}deg`);
      p.body.style.setProperty('--ry', `${p.y.toFixed(2)}deg`);
    }
    if (live) requestAnimationFrame(frame); else running = false;
  };
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  const eye = new IntersectionObserver((all) => { for (const e of all) pics.find((p) => p.pic === e.target).near = e.isIntersecting; wake(); });
  pics.forEach((p) => eye.observe(p.pic));

  if (!touch) {
    for (const p of pics) {
      const band = p.pic.closest('.band');
      band.addEventListener('pointermove', (e) => {
        const b = band.getBoundingClientRect();
        p.ty = ((e.clientX - b.left) / b.width - 0.5) * 22;
        p.tx = (0.5 - (e.clientY - b.top) / b.height) * 14;
        wake();
      });
      band.addEventListener('pointerleave', () => { p.tx = p.ty = 0; wake(); });
    }
  } else {
    const turn = () => {
      for (const p of pics) {
        if (!p.near) continue;
        const b = p.pic.getBoundingClientRect();
        const off = Math.max(-1, Math.min(1, (b.top + b.height / 2 - innerHeight / 2) / innerHeight));
        p.tx = off * -16;
        p.ty = off * (p.pic.closest('.flip') ? -20 : 20);
      }
      wake();
    };
    addEventListener('scroll', turn, { passive: true });
    turn();
    // Only where the browser gives it without asking anybody anything.
    if (typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) {
      addEventListener('deviceorientation', (e) => {
        if (e.beta === null || e.gamma === null) return;
        held.from ??= { b: e.beta, g: e.gamma };
        held.from.b = lerp(held.from.b, e.beta, 0.01); // however it is held becomes straight ahead after a while
        held.from.g = lerp(held.from.g, e.gamma, 0.01);
        held.x = Math.max(-12, Math.min(12, (held.from.b - e.beta) * 0.5));
        held.y = Math.max(-14, Math.min(14, (e.gamma - held.from.g) * 0.6));
        if (pics.some((p) => p.near)) wake();
      });
    }
  }
}

/* The dock's icons grow as the pointer comes near, like a real dock. */
if (!still && !touch) {
  const dock = document.querySelector('.drop nav');
  const icons = [...dock.querySelectorAll('a')];
  dock.addEventListener('pointermove', (e) => icons.forEach((a) => {
    const b = a.getBoundingClientRect();
    a.style.setProperty('--near', Math.exp(-(((e.clientX - b.left - b.width / 2) / 62) ** 2)).toFixed(3));
  }));
  dock.addEventListener('pointerleave', () => icons.forEach((a) => a.style.setProperty('--near', 0)));
}
