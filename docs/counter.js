// Follows people from frame to frame and counts them when they cross the line. No camera or page code in here.
// Coordinates are fractions of the picture's width, for both x and y, so distances mean the same in every direction.

const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
};
const middle = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export class Tracker {
  constructor({ patience = 1500, confirm = 3 } = {}) {
    this.patience = patience; // how long someone can be hidden, in milliseconds
    this.confirm = confirm; // sightings before we believe it is a person
    this.tracks = [];
    this.nextId = 1;
  }

  /** boxes: [{ x, y, w, h, score }]. Returns the people seen in this frame. */
  update(boxes, now) {
    // The detector sometimes sees one person twice.
    const seen = [];
    for (const box of [...boxes].sort((a, b) => b.score - a.score)) if (!seen.some((s) => overlap(s, box) > 0.6)) seen.push(box);

    const pairs = [];
    for (const track of this.tracks) {
      const wait = Math.min(now - track.seenAt, 800);
      const guess = { ...track.box, x: track.box.x + track.vx * wait, y: track.box.y + track.vy * wait };
      const from = middle(guess);
      const size = Math.hypot(track.box.w, track.box.h);
      for (const box of seen) {
        const to = middle(box);
        const far = Math.hypot(to.x - from.x, to.y - from.y) / size;
        const ratio = Math.hypot(box.w, box.h) / size;
        const shared = overlap(guess, box);
        if ((far > 0.6 && shared < 0.1) || ratio > 2 || ratio < 0.5) continue;
        pairs.push({ track, box, cost: far + (1 - shared) * 0.5 + Math.abs(Math.log(ratio)) * 0.3 });
      }
    }
    pairs.sort((a, b) => a.cost - b.cost);
    const matched = new Map();
    const used = new Set();
    for (const { track, box } of pairs) {
      if (matched.has(track) || used.has(box)) continue;
      matched.set(track, box);
      used.add(box);
    }

    for (const [track, box] of matched) {
      const time = Math.max(now - track.seenAt, 1);
      const a = middle(track.box);
      const b = middle(box);
      track.vx = track.vx * 0.6 + ((b.x - a.x) / time) * 0.4;
      track.vy = track.vy * 0.6 + ((b.y - a.y) / time) * 0.4;
      Object.assign(track, { box, point: b, seenAt: now, hits: track.hits + 1 });
    }
    for (const box of seen) {
      if (!used.has(box)) this.tracks.push({ id: this.nextId++, box, point: middle(box), vx: 0, vy: 0, seenAt: now, hits: 1 });
    }
    this.tracks = this.tracks.filter((t) => now - t.seenAt <= (t.hits < this.confirm ? 400 : this.patience));
    return this.tracks.filter((t) => t.seenAt === now && t.hits >= this.confirm);
  }
}

/** Which side of the line a point is on, and how far from it. */
function place(line, p) {
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const length = Math.hypot(dx, dy) || 1e-9;
  return (dx * (p.y - line.a.y) - dy * (p.x - line.a.x)) / length;
}

/** Did the walk from p to q pass between the two ends of the line? */
function passes(line, p, q) {
  const before = place(line, p);
  const after = place(line, q);
  const t = before / (before - after);
  const x = p.x + (q.x - p.x) * t;
  const y = p.y + (q.y - p.y) * t;
  const dx = line.b.x - line.a.x;
  const dy = line.b.y - line.a.y;
  const along = ((x - line.a.x) * dx + (y - line.a.y) * dy) / (dx * dx + dy * dy || 1e-9);
  return along >= -0.05 && along <= 1.05;
}

/** With the line drawn from top to bottom, walking left to right is "in". Set flip to swap that. */
export class LineCounter {
  constructor(line, { flip = false } = {}) {
    this.line = line;
    this.flip = flip;
    this.last = new Map(); // person -> the last place they were clearly on one side
  }

  setLine(line) {
    this.line = line;
    this.last.clear(); // moving the line must not count the people standing around it
  }

  /** Returns [{ id, direction: 'in' | 'out' }] for the people who crossed since the last frame. */
  update(people, now) {
    const crossed = [];
    for (const person of people) {
      const distance = place(this.line, person.point);
      // Someone standing on the line wobbles from side to side. Wait until they are clearly past it.
      const margin = Math.max(0.01, Math.min(person.box.w, person.box.h) * 0.15);
      if (Math.abs(distance) < margin) continue;
      const side = Math.sign(distance);
      const before = this.last.get(person.id);
      if (before && before.side !== side && passes(this.line, before.point, person.point)) {
        crossed.push({ id: person.id, direction: (side < 0) !== this.flip ? 'in' : 'out' });
      }
      this.last.set(person.id, { side, point: person.point, at: now });
    }
    for (const [id, seen] of this.last) if (now - seen.at > 60000) this.last.delete(id);
    return crossed;
  }
}

/* ---------- the numbers ---------- */

const two = (n) => String(n).padStart(2, '0');
export const dayKey = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const emptyDay = () => ({ in: Array(24).fill(0), out: Array(24).fill(0) });
const sum = (list) => list.reduce((a, b) => a + b, 0);

export class Diary {
  /** store: anything with getItem and setItem, such as localStorage. */
  constructor(store, name = 'doorcount') {
    this.store = store;
    this.name = name;
    this.days = {};
    try {
      const saved = JSON.parse(store?.getItem(name) || '{}');
      for (const [key, day] of Object.entries(saved)) {
        const good = (list) => Array.isArray(list) && list.length === 24 && list.every((n) => Number.isInteger(n) && n >= 0);
        if (/^\d{4}-\d\d-\d\d$/.test(key) && good(day?.in) && good(day?.out)) this.days[key] = { in: day.in, out: day.out };
      }
    } catch { /* unreadable, so start fresh */ }
  }

  add(direction, date) {
    const day = (this.days[dayKey(date)] ||= emptyDay());
    day[direction][date.getHours()]++;
    this.save();
  }

  day(date) {
    const day = this.days[dayKey(date)] || emptyDay();
    const totals = { in: sum(day.in), out: sum(day.out) };
    return { ...totals, inside: Math.max(0, totals.in - totals.out), hours: day };
  }

  recent(date, count = 7) {
    return Array.from({ length: count }, (_, i) => {
      const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() - i);
      return { date: d, ...this.day(d) };
    });
  }

  clearDay(date) {
    delete this.days[dayKey(date)];
    this.save();
  }

  csv() {
    const rows = ['date,hour,in,out'];
    for (const key of Object.keys(this.days).sort()) {
      const day = this.days[key];
      for (let h = 0; h < 24; h++) if (day.in[h] || day.out[h]) rows.push(`${key},${two(h)}:00,${day.in[h]},${day.out[h]}`);
    }
    return `${rows.join('\r\n')}\r\n`;
  }

  save() {
    try {
      this.store?.setItem(this.name, JSON.stringify(this.days));
      this.failed = false;
    } catch {
      this.failed = true; // storage is full or blocked; keep counting in memory
    }
  }
}
