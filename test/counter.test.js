import test from 'node:test';
import assert from 'node:assert/strict';
import { Diary, LineCounter, Tracker } from '../docs/counter.js';
import { PretendDoor } from '../docs/pretend.js';

const line = { a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 0.6 } };
const box = (x, y = 0.3, size = 0.1) => ({ x: x - size / 2, y: y - size, w: size, h: size * 2, score: 0.9 });

/** Plays a list of frames, each a list of boxes, at 10 frames a second. */
function play(frames, { counter = new LineCounter(line), tracker = new Tracker(), every = 100 } = {}) {
  const total = { in: 0, out: 0 };
  frames.forEach((boxes, i) => {
    for (const c of counter.update(tracker.update(boxes, i * every), i * every)) total[c.direction]++;
  });
  return { ...total, tracker };
}
const walk = (from, to, steps = 30) => Array.from({ length: steps }, (_, i) => from + ((to - from) * i) / (steps - 1));

// Left to right across a line drawn from top to bottom.
const across = () => play(walk(0.1, 0.9).map((x) => [box(x)]));

test('one person walking through is counted once, in the right direction', () => {
  const right = across();
  const left = play(walk(0.9, 0.1).map((x) => [box(x)]));
  assert.equal(right.in + right.out, 1);
  assert.equal(left.in + left.out, 1);
  assert.deepEqual([right.in, left.out], [1, 1], 'left to right is in');
  const flipped = play(walk(0.1, 0.9).map((x) => [box(x)]), { counter: new LineCounter(line, { flip: true }) });
  assert.equal(flipped.in, right.out);
});

test('someone who stands on the line and wobbles is not counted again and again', () => {
  const frames = [...walk(0.2, 0.5, 15), ...Array.from({ length: 80 }, (_, i) => 0.5 + (i % 2 ? 0.012 : -0.012)), ...walk(0.5, 0.2, 15)];
  const r = play(frames.map((x) => [box(x)]));
  assert.deepEqual([r.in, r.out], [0, 0]);
});

test('coming in and leaving again counts one of each', () => {
  const r = play([...walk(0.2, 0.8), ...walk(0.8, 0.2)].map((x) => [box(x)]));
  assert.deepEqual([r.in, r.out], [1, 1]);
});

test('two people passing each other in the doorway are both counted', () => {
  const a = walk(0.1, 0.9);
  const b = walk(0.9, 0.1);
  const r = play(a.map((x, i) => [box(x, 0.3), box(b[i], 0.36)]));
  assert.deepEqual([r.in, r.out], [1, 1]);
});

test('a person the detector loses for a moment, right at the line, is still counted once', () => {
  const r = play(walk(0.1, 0.9, 40).map((x, i) => (i >= 17 && i <= 23 ? [] : [box(x)])));
  assert.equal(r.in + r.out, 1);
});

test('walking past the end of the line does not count', () => {
  const short = { a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 0.15 } };
  const r = play(walk(0.1, 0.9).map((x) => [box(x, 0.45)]), { counter: new LineCounter(short) });
  assert.deepEqual([r.in, r.out], [0, 0]);
});

test('a slanted line works too', () => {
  const slanted = { a: { x: 0.2, y: 0.1 }, b: { x: 0.8, y: 0.5 } };
  const r = play(walk(0.05, 0.55).map((y) => [box(0.5, y)]), { counter: new LineCounter(slanted) });
  assert.equal(r.in + r.out, 1);
});

test('a flicker seen in one or two frames is not a person', () => {
  const r = play([[box(0.45)], [box(0.55)], [], [], [], [], []]);
  assert.deepEqual([r.in, r.out], [0, 0]);
});

test('seeing the same person twice does not count them twice', () => {
  const r = play(walk(0.1, 0.9).map((x) => [box(x), { ...box(x + 0.008), score: 0.5 }]));
  assert.equal(r.in + r.out, 1);
});

test('moving the line does not count the people standing around it', () => {
  const tracker = new Tracker();
  const counter = new LineCounter(line);
  let crossed = 0;
  for (let i = 0; i < 20; i++) {
    if (i === 10) counter.setLine({ a: { x: 0.2, y: 0 }, b: { x: 0.2, y: 0.6 } });
    crossed += counter.update(tracker.update([box(0.35)], i * 100), i * 100).length;
  }
  assert.equal(crossed, 0);
});

test('the pretend door agrees with the counter over ten busy minutes', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const door = new PretendDoor(random);
  const tracker = new Tracker();
  const counter = new LineCounter(line);
  const total = { in: 0, out: 0 };
  for (let now = 0; now < 600000; now += 100) {
    door.step(now);
    for (const c of counter.update(tracker.update(door.boxes(), now), now)) total[c.direction]++;
  }
  const real = door.crossed.in + door.crossed.out;
  assert.ok(real > 200, `${real} people walked`);
  assert.ok(Math.abs(total.in - door.crossed.in) / door.crossed.in < 0.05, `in: counted ${total.in}, really ${door.crossed.in}`);
  assert.ok(Math.abs(total.out - door.crossed.out) / door.crossed.out < 0.05, `out: counted ${total.out}, really ${door.crossed.out}`);
});

test('the diary keeps days apart, survives a restart, and exports', () => {
  const memory = new Map();
  const store = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  const diary = new Diary(store);
  diary.add('in', new Date(2026, 11, 22, 23, 59));
  diary.add('in', new Date(2026, 11, 23, 9, 5));
  diary.add('in', new Date(2026, 11, 23, 9, 40));
  diary.add('out', new Date(2026, 11, 23, 10, 0));
  const again = new Diary(store);
  const today = again.day(new Date(2026, 11, 23, 18));
  assert.deepEqual([today.in, today.out, today.inside], [2, 1, 1]);
  assert.deepEqual(again.recent(new Date(2026, 11, 23), 3).map((d) => d.in), [2, 1, 0]);
  assert.equal(again.csv(), 'date,hour,in,out\r\n2026-12-22,23:00,1,0\r\n2026-12-23,09:00,2,0\r\n2026-12-23,10:00,0,1\r\n');
  again.clearDay(new Date(2026, 11, 23));
  assert.equal(new Diary(store).day(new Date(2026, 11, 23)).in, 0);
  assert.equal(new Diary(store).day(new Date(2026, 11, 22)).in, 1);
});

test('more people leaving than arriving never shows a negative number inside', () => {
  const diary = new Diary(null);
  diary.add('out', new Date(2026, 0, 1, 9));
  assert.equal(diary.day(new Date(2026, 0, 1)).inside, 0);
});

test('damaged or blocked storage does not stop the counting', () => {
  for (const text of ['not json', '[]', '{"2026-01-01":{"in":[1],"out":"x"}}', '{"<b>":{"in":[],"out":[]}}']) assert.deepEqual(new Diary({ getItem: () => text, setItem() {} }).days, {});
  const full = new Diary({ getItem: () => null, setItem() { throw new Error('full'); } });
  full.add('in', new Date(2026, 0, 1, 9));
  assert.equal(full.day(new Date(2026, 0, 1)).in, 1);
  assert.equal(full.failed, true);
});
