// Marks the section in view in the top bar, and lets a card's border follow the pointer.
const links = [...document.querySelectorAll('.bar nav a')];
const parts = links.map((a) => document.querySelector(a.hash));
function mark() {
  const line = innerHeight * 0.4;
  let now = -1;
  parts.forEach((p, i) => { if (p.getBoundingClientRect().top < line) now = i; });
  if (scrollY + innerHeight > document.documentElement.scrollHeight - 80) now = parts.length - 1;
  links.forEach((a, i) => (i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
}
let waiting = false;
addEventListener('scroll', () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; mark(); });
}, { passive: true });
mark();

if (matchMedia('(hover: hover)').matches) {
  for (const card of document.querySelectorAll('.card, .more li, .group')) {
    card.addEventListener('pointermove', (e) => {
      const box = card.getBoundingClientRect();
      card.style.setProperty('--x', `${e.clientX - box.left}px`);
      card.style.setProperty('--y', `${e.clientY - box.top}px`);
    });
  }
}
