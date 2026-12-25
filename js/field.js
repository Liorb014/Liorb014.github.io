// The honeycomb behind the opening and the closing: it lights up under a pointer or a finger, and rings run through it when something happens.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const HEX = new Path2D();
for (let i = 0; i < 6; i++) {
  const a = Math.PI / 6 + (i * Math.PI) / 3;
  HEX[i ? 'lineTo' : 'moveTo'](Math.cos(a), Math.sin(a));
}
HEX.closePath();

export class Field {
  constructor(host, colors, tint = '#1f5eff') {
    this.host = host;
    this.tint = rgb(tint);
    this.colors = colors;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'field';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.rings = [];
    this.pointer = null;
    this.seen = false;
    this.running = false;
    this.size();
    new ResizeObserver(() => this.size()).observe(host);
    new MutationObserver(() => this.size(true)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (still) return;

    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(host);
    document.addEventListener('visibilitychange', () => this.wake());
    if (!touch) {
      host.addEventListener('pointermove', (e) => { this.pointer = this.at(e); this.wake(); });
      host.addEventListener('pointerleave', () => { this.pointer = null; });
    }
    host.addEventListener('pointerdown', (e) => { const p = this.at(e); this.ring(p.x, p.y, this.pick(), 1, 420); });
    // With nobody touching it, a slow ring starts somewhere now and then.
    setInterval(() => {
      if (this.seen && !document.hidden) this.ring(Math.random() * this.w, Math.random() * Math.min(this.h, 900), this.pick(), 0.5, 260);
    }, 2600);
  }

  pick() { return this.colors[Math.floor(Math.random() * this.colors.length)]; }
  at(e) { const box = this.canvas.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top }; }

  size(force = false) {
    const [w, h] = [this.host.clientWidth, this.host.clientHeight];
    if (!w || !h || (!force && w === this.w && h === this.h)) return;
    [this.w, this.h] = [w, h];
    const dpr = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const css = getComputedStyle(this.host);
    this.strong = parseFloat(css.getPropertyValue('--hex-glow')) || 0.2;
    const r = (this.r = w < 700 ? 25 : 33);
    const [dx, dy] = [r * Math.sqrt(3), r * 1.5];
    this.cells = [];
    for (let row = 0; row * dy < h + r; row++) {
      for (let col = 0; col * dx < w + dx; col++) this.cells.push({ x: col * dx + (row % 2 ? dx / 2 : 0), y: row * dy, e: 0, c: [0, 0, 0] });
    }
    // The faint grid never changes, so it is drawn once and copied.
    this.grid = document.createElement('canvas');
    this.grid.width = this.canvas.width;
    this.grid.height = this.canvas.height;
    const g = this.grid.getContext('2d');
    g.strokeStyle = css.getPropertyValue('--hex-line').trim() || '#1f5eff14';
    for (const { x, y } of this.cells) {
      g.setTransform(dpr * (r - 2), 0, 0, dpr * (r - 2), x * dpr, y * dpr);
      g.lineWidth = 1.1 / r;
      g.stroke(HEX);
    }
    this.paint();
  }

  /** A ring of light that grows from a point. */
  ring(x, y, color, power = 1, reach = 700) {
    if (still || !this.seen) return;
    if (this.rings.length > 7) this.rings.shift();
    this.rings.push({ x, y, c: rgb(color), power, reach, born: performance.now() });
    this.wake();
  }

  wake() {
    if (this.running || !this.seen || document.hidden || still) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const fade = Math.exp(-dt * 2.6);
    this.rings = this.rings.filter((k) => (k.d = ((now - k.born) / 1000) * 460) < k.reach);
    const p = this.pointer;
    let live = this.rings.length > 0 || Boolean(p);
    for (const cell of this.cells) {
      cell.e *= fade;
      if (p) {
        const d = Math.hypot(cell.x - p.x, cell.y - p.y);
        if (d < 150) this.light(cell, (1 - d / 150) ** 1.4, this.tint);
      }
      for (const k of this.rings) {
        const off = Math.abs(Math.hypot(cell.x - k.x, cell.y - k.y) - k.d);
        if (off < 62) this.light(cell, (1 - off / 62) * k.power * (1 - k.d / k.reach), k.c);
      }
      if (cell.e > 0.012) live = true;
    }
    this.paint();
    if (live && this.seen && !document.hidden) requestAnimationFrame((t) => this.frame(t));
    else this.running = false;
  }

  light(cell, e, c) {
    if (e <= cell.e) return;
    cell.e = e;
    cell.c = c;
  }

  paint() {
    const { ctx, dpr, r } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.grid, 0, 0);
    for (const { x, y, e, c } of this.cells) {
      if (e < 0.012) continue;
      const s = dpr * (r - 2) * (0.62 + 0.38 * e);
      ctx.setTransform(s, 0, 0, s, x * dpr, y * dpr);
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${(e * this.strong).toFixed(3)})`;
      ctx.fill(HEX);
    }
  }
}

/** The winner's party: tiles fly out over the page from a point in the window, and the canvas goes away with the last one. */
export function party(x, y, colors) {
  if (still || document.hidden) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'party';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  const [w, h] = [innerWidth, innerHeight];
  [canvas.width, canvas.height] = [w * dpr, h * dpr];
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  let bits = Array.from({ length: touch ? 70 : 120 }, (_, i) => {
    const [a, v] = [Math.random() * Math.PI * 2, 160 + Math.random() * 640];
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 360, s: 5 + Math.random() * 10, t: Math.random() * 6, vt: (Math.random() - 0.5) * 9, c: colors[i % colors.length], life: 1 };
  });
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of bits) {
      b.vy += 900 * dt;
      b.vx *= 1 - 0.9 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.t += b.vt * dt;
      b.life -= dt / 2.6;
      const [cos, sin, s] = [Math.cos(b.t), Math.sin(b.t), b.s * dpr];
      ctx.setTransform(cos * s, sin * s, -sin * s * 0.7, cos * s * 0.7, b.x * dpr, b.y * dpr);
      ctx.globalAlpha = Math.max(0, Math.min(1, b.life * 2));
      ctx.fillStyle = b.c;
      ctx.fill(HEX);
    }
    bits = bits.filter((b) => b.life > 0 && b.y < h + 30);
    if (bits.length) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}
