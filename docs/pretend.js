// The pretend shop door shown before you turn on a camera. The people are drawn, the counting is real.

const LOOKS = [
  ['#1f3fd6', '#6b3f2a'], ['#d9540b', '#4a2c1d'], ['#0a7f4f', '#8a5a3c'], ['#a3195b', '#5b3624'], ['#f0b400', '#3f2618'], ['#5b3fb8', '#7a4c32'],
];

export class PretendDoor {
  constructor(random = Math.random) {
    this.random = random;
    this.walkers = [];
    this.nextAt = 0;
    this.last = null;
    this.crossed = { in: 0, out: 0 };
  }

  step(now) {
    const time = this.last === null ? 0 : Math.min(now - this.last, 200);
    this.last = now;
    if (now >= this.nextAt && this.walkers.length < 5) {
      const goingIn = this.random() < 0.6;
      const tall = 0.27 + this.random() * 0.07;
      this.walkers.push({
        x: goingIn ? -0.08 : 1.08, dir: goingIn ? 1 : -1, floor: 0.44 + this.random() * 0.09, tall,
        speed: 0.00012 + this.random() * 0.00007, look: LOOKS[Math.floor(this.random() * LOOKS.length)], bag: this.random() < 0.4, phase: this.random() * 6,
      });
      this.walkers.sort((a, b) => a.floor - b.floor);
      this.nextAt = now + 900 + this.random() * 1900;
    }
    for (const w of this.walkers) {
      const before = w.x;
      w.x += w.dir * w.speed * time;
      w.phase += time * 0.009;
      if (before < 0.5 !== w.x < 0.5) this.crossed[w.dir > 0 ? 'in' : 'out']++;
    }
    this.walkers = this.walkers.filter((w) => w.x > -0.12 && w.x < 1.12);
  }

  /** What a detector would report, with the small errors a real one makes. */
  boxes() {
    const wobble = () => (this.random() - 0.5) * 0.008;
    return this.walkers.filter((w) => w.x > 0.01 && w.x < 0.99 && this.random() > 0.05).map((w) => ({
      x: w.x - w.tall * 0.2 + wobble(), y: w.floor - w.tall + wobble(), w: w.tall * 0.4, h: w.tall, score: 0.8,
    }));
  }

  draw(ctx, width, height) {
    const u = width; // one unit is the picture's width
    ctx.fillStyle = '#dfe7f5';
    ctx.fillRect(0, 0, width, height);
    // street on the left, shop on the right
    ctx.fillStyle = '#bfd3f2';
    ctx.fillRect(0, 0, 0.47 * u, 0.36 * u);
    ctx.fillStyle = '#9fb4d6';
    for (const [x, w, h] of [[0.02, 0.1, 0.18], [0.14, 0.08, 0.25], [0.24, 0.13, 0.15]]) ctx.fillRect(x * u, (0.36 - h) * u, w * u, h * u);
    ctx.fillStyle = '#aab4c4';
    ctx.fillRect(0, 0.36 * u, 0.5 * u, height);
    ctx.fillStyle = '#f3e2c4';
    ctx.fillRect(0.5 * u, 0.36 * u, 0.5 * u, height);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0.53 * u, 0, 0.47 * u, 0.36 * u);
    // shelves
    for (const y of [0.09, 0.18, 0.27]) {
      ctx.fillStyle = '#c99b63';
      ctx.fillRect(0.62 * u, y * u, 0.34 * u, 0.008 * u);
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = LOOKS[(i + Math.round(y * 100)) % LOOKS.length][0];
        const h = 0.028 + ((i * 7) % 5) * 0.006;
        ctx.fillRect((0.63 + i * 0.036) * u, (y - h) * u, 0.024 * u, h * u);
      }
    }
    // door frame
    ctx.fillStyle = '#17204a';
    ctx.fillRect(0.47 * u, 0, 0.06 * u, 0.09 * u);
    ctx.fillRect(0.47 * u, 0, 0.012 * u, 0.36 * u);
    ctx.fillRect(0.518 * u, 0, 0.012 * u, 0.36 * u);
    for (const w of this.walkers) this.person(ctx, w, u);
  }

  person(ctx, w, u) {
    const h = w.tall * u;
    const x = w.x * u;
    const floor = w.floor * u;
    const swing = Math.sin(w.phase);
    ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(23,32,74,.18)';
    ctx.beginPath();
    ctx.ellipse(x, floor, h * 0.17, h * 0.03, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#17204a';
    ctx.lineWidth = h * 0.085;
    for (const s of [swing, -swing]) {
      ctx.beginPath();
      ctx.moveTo(x, floor - h * 0.45);
      ctx.lineTo(x + s * h * 0.13, floor - h * 0.03);
      ctx.stroke();
    }
    if (w.bag) {
      ctx.fillStyle = '#c99b63';
      ctx.fillRect(x - swing * h * 0.12 - h * 0.06, floor - h * 0.42, h * 0.12, h * 0.15);
    }
    ctx.fillStyle = w.look[0];
    ctx.beginPath();
    ctx.roundRect(x - h * 0.12, floor - h * 0.82, h * 0.24, h * 0.42, h * 0.08);
    ctx.fill();
    ctx.strokeStyle = w.look[1];
    ctx.lineWidth = h * 0.05;
    ctx.beginPath();
    ctx.moveTo(x, floor - h * 0.74);
    ctx.lineTo(x - swing * h * 0.12, floor - h * 0.44);
    ctx.stroke();
    ctx.fillStyle = w.look[1];
    ctx.beginPath();
    ctx.arc(x, floor - h * 0.91, h * 0.085, 0, 7);
    ctx.fill();
  }
}
