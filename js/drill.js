// AutoOps, acted out: the visitor breaks a server and follows the alert through the agents.
// The steps, the alerts and the decision (only a CPU alert has a known fix) are the ones in the AutoOps repository.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const flow = document.querySelector('#autoops .flow');
const steps = [...flow.children];
const last = steps[4];
const usual = [last.querySelector('b').textContent, last.querySelector('span').textContent];

const CASES = [
  { label: 'Overload a server', end: ['Fixed', 'Nobody had to wake up'], good: true, lines: [
    ['prometheus', 'HighCPUUsage: CPU above 80% on backend-1'],
    ['monitor-agent', 'detect: new alert, incident opened'],
    ['triage-agent', 'classify: high, likely a runaway process'],
    ['remediation-agent', 'restart_pod: a known CPU pattern, pod restarted'],
    ['monitor-agent', 'alert cleared, incident resolved'],
  ] },
  { label: 'Take one down', end: ['Handed over', 'A person takes it from here'], good: false, lines: [
    ['prometheus', 'InstanceDown: no answer from backend-1 for 30s'],
    ['monitor-agent', 'detect: new alert, incident opened'],
    ['triage-agent', 'classify: critical, the server stopped answering'],
    ['remediation-agent', 'no known fix for this one, so it hands off'],
    ['incident', 'escalated to a person'],
  ] },
];

const panel = document.createElement('div');
panel.className = 'drill';
panel.innerHTML = '<div class="try"><p>Break something:</p></div><ol class="log" aria-label="What the agents write down"></ol><p class="small">A replay with example data. The agents and their decisions are the real ones.</p>';
const log = panel.querySelector('.log');
let run = 0;

function play(c, buttons) {
  const mine = ++run;
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(CASES[i] === c)));
  log.replaceChildren();
  flow.classList.add('acting');
  flow.classList.toggle('bad', !c.good);
  steps.forEach((li) => li.classList.remove('on', 'done'));
  [last.querySelector('b').textContent, last.querySelector('span').textContent] = usual;
  c.lines.forEach(([who, what], i) => setTimeout(() => {
    if (mine !== run) return;
    if (i) steps[i - 1].classList.replace('on', 'done');
    steps[i].classList.add(i === 4 ? 'done' : 'on');
    if (i === 4) [last.querySelector('b').textContent, last.querySelector('span').textContent] = c.end;
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('b'), { textContent: who }), ` ${what}`);
    log.append(li);
  }, still ? 0 : 250 + i * 1050));
}

const buttons = CASES.map((c) => Object.assign(document.createElement('button'), { type: 'button', className: 'mini', textContent: c.label }));
buttons.forEach((b, i) => { b.setAttribute('aria-pressed', 'false'); b.onclick = () => play(CASES[i], buttons); });
panel.querySelector('.try').append(...buttons);
flow.after(panel);

// The first one plays by itself when the card comes to rest in view.
let soon = 0;
new IntersectionObserver(([e], me) => {
  clearTimeout(soon);
  if (run) me.disconnect();
  else if (e.isIntersecting) soon = setTimeout(() => { if (!run) play(CASES[0], buttons); }, 700);
}, { threshold: 0.6 }).observe(panel);
