// The bar: marks the section in view, slides the light under it, and opens as a menu on a phone.
const isle = document.getElementById('isle');
const burger = document.getElementById('burger');
const links = [...isle.querySelectorAll('nav a')];
const glide = isle.querySelector('.glide');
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

const menu = (open) => {
  isle.classList.toggle('unfold', open);
  burger.setAttribute('aria-expanded', String(open));
};
const isOpen = () => isle.classList.contains('unfold');
burger.addEventListener('click', () => menu(!isOpen()));
isle.addEventListener('click', (e) => { if (e.target.closest('a')) menu(false); });
document.addEventListener('pointerdown', (e) => { if (isOpen() && !isle.contains(e.target)) menu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { menu(false); burger.focus(); } });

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
