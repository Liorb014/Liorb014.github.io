// QuickMath's explanation of an addition, step by step, as its server writes it (QuestionAlgorithmsFunctions.java).
export function explain(a, b) {
  const split = (n) => [Math.floor(n / 100) * 100, Math.floor((n % 100) / 10) * 10, n % 10];
  const written = (n) => {
    const names = ['hundreds', 'tens', 'ones'];
    return `${n} = ` + split(n).map((v, i) => (v ? `${v} (${names[i]})` : '')).filter(Boolean).join(' + ');
  };
  const [A, B] = [split(a), split(b)];
  const sums = A.map((v, i) => v + B[i]);
  const line = (i, name) =>
    A[i] && B[i] ? `Combine the ${name}: ${A[i]} + ${B[i]} = ${sums[i]}` : sums[i] ? `From the ${name} we only have: ${sums[i]}` : '';
  return {
    question: `${a} + ${b} = ${a + b}`,
    steps: [
      ['Write the numbers', [written(a), written(b)]],
      ['Combine the parts', [line(2, 'ones'), line(1, 'tens'), line(0, 'hundreds')].filter(Boolean)],
      ['Now combine all the parts', [`${sums[0]} + ${sums[1]} + ${sums[2]} = ${a + b}`]],
    ],
  };
}

if (typeof document !== 'undefined') {
  const pick = () => 101 + Math.floor(Math.random() * 399);
  const button = document.getElementById('sum');
  button.hidden = false;
  button.onclick = () => {
    const { question, steps } = explain(pick(), pick());
    document.getElementById('q').textContent = question;
    document.getElementById('steps').replaceChildren(...steps.map(([title, lines]) => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = title;
      li.append(b, ...lines.map((text) => Object.assign(document.createElement('span'), { textContent: text })));
      return li;
    }));
  };
}
