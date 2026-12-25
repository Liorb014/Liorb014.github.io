// The dock: marks the section in view and slides the light to it.
const bar = document.getElementById('bar');
const links = [...bar.querySelectorAll('nav a')];
const glide = bar.querySelector('.glide');
const parts = links.map((a) => document.querySelector(a.hash));

let lit = null;
function slide() {
  const a = links[lit];
  glide.classList.toggle('on', Boolean(a));
  if (!a) return;
  glide.style.setProperty('--x', `${a.offsetLeft}px`);
  glide.style.setProperty('--w', `${a.offsetWidth}px`);
}
function mark() {
  const line = innerHeight * 0.4;
  let now = -1;
  parts.forEach((p, i) => { if (p.getBoundingClientRect().top < line) now = i; });
  if (scrollY + innerHeight > document.documentElement.scrollHeight - 80) now = parts.length - 1;
  bar.classList.toggle('moved', scrollY > 12);
  if (now === lit) return;
  lit = now;
  links.forEach((a, i) => (i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  slide();
}
let waiting = false;
addEventListener('scroll', () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; mark(); });
}, { passive: true });
addEventListener('resize', slide);
document.fonts?.ready.then(slide);
mark();

// Dark mode: follows the phone or computer until the button is pressed, then keeps the choice.
const mode = document.getElementById('mode');
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
const wear = (theme) => {
  root.dataset.theme = theme;
  mode.setAttribute('aria-pressed', String(theme === 'dark'));
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#0b0d14' : '#ffffff';
};
// The new colours grow out of the button in a circle, where the browser can do it.
function spread(change) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { change(); return; }
  const b = mode.getBoundingClientRect();
  const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.add('turning');
  const turn = document.startViewTransition(change);
  turn.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  turn.finished.finally(() => root.classList.remove('turning'));
}
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } };
wear(root.dataset.theme === 'dark' ? 'dark' : 'light');
mode.hidden = false;
mode.addEventListener('click', () => {
  const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  spread(() => wear(theme));
  try { localStorage.setItem('theme', theme); } catch { /* the choice lasts until the page is closed */ }
});
system.addEventListener('change', (e) => { if (!saved()) wear(e.matches ? 'dark' : 'light'); });

// Long explanations start closed where there is little room.
if (matchMedia('(max-width: 1040px), (max-height: 779px)').matches) document.querySelectorAll('details.facts').forEach((d) => { d.open = false; });

// A card's border follows the pointer.
if (matchMedia('(hover: hover)').matches) {
  for (const card of document.querySelectorAll('.card, .more li, .group')) {
    card.addEventListener('pointermove', (e) => {
      const box = card.getBoundingClientRect();
      card.style.setProperty('--x', `${e.clientX - box.left}px`);
      card.style.setProperty('--y', `${e.clientY - box.top}px`);
    });
  }
}
