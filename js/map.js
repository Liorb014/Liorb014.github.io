// Skills and projects, both ways: a skill shows the projects it was used in, a project shows what it is built with.
// It is read from the tags on this page, plus a few facts the tags leave out.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wrap = document.querySelector('#skills .wrap');
const text = (el) => { const c = el.cloneNode(true); c.querySelectorAll('.vh,svg').forEach((x) => x.remove()); return c.textContent.trim(); };

const GAMES = ['colonist-rush', 'oiltofly', 'casino-81', 'secret-fingler'];
const ALSO = {
  SQL: ['oiltofly', 'casino-81', 'autoops', 'quickmath', 'social-network'],
  REST: ['autoops', 'quickmath', 'social-network'],
  Vite: ['casino-81', 'quickmath'], Vitest: ['casino-81'], SQLite: ['oiltofly'], pytest: ['autoops'], 'GitHub Actions': ['autoops'],
  HTML: GAMES, CSS: GAMES, Render: GAMES,
  Git: [...GAMES, 'autoops', 'quickmath', 'social-network'],
};

const projects = [...document.querySelectorAll('.band, .card')].map((el) => ({
  id: el.id, name: text(el.querySelector('h3')), color: getComputedStyle(el).getPropertyValue('--a').trim(),
  tags: new Set([...el.querySelectorAll('.tags li')].map(text)),
}));
for (const [skill, ids] of Object.entries(ALSO)) for (const p of projects) if (ids.includes(p.id)) p.tags.add(skill);
const small = [...document.querySelectorAll('.more li')].map((el) => ({ name: text(el.querySelector('h3')), tags: new Set(text(el.querySelector('.mono')).split(', ')) }));

const skills = [...wrap.querySelectorAll('.group li')].map((li) => {
  const name = text(li);
  const big = projects.filter((p) => p.tags.has(name));
  const few = small.filter((p) => p.tags.has(name));
  if (!big.length && !few.length) return { name, el: li, big, few };
  const el = document.createElement('button');
  el.type = 'button';
  el.append(...li.childNodes);
  li.append(el);
  li.classList.add('tap');
  return { name, el: li, button: el, big, few };
});

const rail = document.createElement('div');
rail.className = 'rail';
rail.setAttribute('role', 'group');
rail.setAttribute('aria-label', 'Projects');
const hint = Object.assign(document.createElement('p'), { className: 'hint' });
hint.textContent = 'Tap a project to see what it is built with, or a skill to see where I used it.';
for (const p of projects) {
  p.button = Object.assign(document.createElement('button'), { type: 'button', textContent: p.name });
  p.button.style.setProperty('--a', p.color);
  rail.append(p.button);
}
const head = document.createElement('div');
head.className = 'used';
head.append(rail, hint);
wrap.querySelector('.skills').before(head);

const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
let picked = null, timers = [];
function light(key, on, color, line) {
  timers.forEach(clearTimeout);
  timers = [];
  picked = key;
  const all = [...skills.map((s) => s.el), ...projects.map((p) => p.button)];
  all.forEach((el) => { el.classList.toggle('dim', Boolean(key) && !on.includes(el)); el.classList.remove('lit'); });
  on.forEach((el, i) => {
    el.style.setProperty('--on', color(el));
    timers.push(setTimeout(() => el.classList.add('lit'), still ? 0 : i * 55));
  });
  projects.forEach((p) => p.button.setAttribute('aria-pressed', String(key === p)));
  skills.forEach((s) => s.button?.setAttribute('aria-pressed', String(key === s)));
  hint.textContent = line;
  const first = on.find((el) => rail.contains(el));
  if (first && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: first.offsetLeft - 20, behavior: still ? 'auto' : 'smooth' });
}
const clear = () => light(null, [], () => '', 'Tap a project to see what it is built with, or a skill to see where I used it.');
function project(p) {
  if (picked === p) { clear(); return; }
  const used = skills.filter((s) => s.big.includes(p));
  light(p, [p.button, ...used.map((s) => s.el)], () => p.color, `${p.name} is built with ${listed(used.map((s) => s.name))}.`);
}
function skill(s) {
  if (picked === s) { clear(); return; }
  const n = s.few.length;
  const names = [...s.big.map((p) => p.name), ...(n > 2 || (n && s.big.length > 3) ? [`${n} smaller projects`] : s.few.map((p) => p.name))];
  light(s, [s.el, ...s.big.map((p) => p.button)], (el) => projects.find((p) => p.button === el)?.color ?? 'var(--accent)', `I used ${s.name} in ${listed(names)}.`);
}

let tour = null;
const mine = (f) => () => { clearInterval(tour); tour = null; toured = true; hint.setAttribute('aria-live', 'polite'); f(); };
let toured = false;
projects.forEach((p) => { p.button.onclick = mine(() => project(p)); });
skills.forEach((s) => { if (s.button) s.button.onclick = mine(() => skill(s)); });

// Until somebody taps, it goes through the projects once by itself.
if (!still) {
  new IntersectionObserver(([e], me) => {
    if (!e.isIntersecting) { clearInterval(tour); tour = null; return; }
    if (toured) { me.disconnect(); return; }
    let i = 0;
    const next = () => { if (i < projects.length) project(projects[i++]); else { clearInterval(tour); toured = true; clear(); } };
    next();
    tour = setInterval(next, 2400);
  }, { threshold: 0.25 }).observe(wrap.querySelector('.skills'));
}
