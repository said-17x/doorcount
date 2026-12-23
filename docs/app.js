import { Diary, LineCounter, Tracker } from './counter.js';
import { loadFinder } from './finder.js';
import { PretendDoor } from './pretend.js';
import { WORDS } from './words.js';

const $ = (id) => document.getElementById(id);
const video = $('video');
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const PAUSE = 90; // milliseconds of rest between looks, so the computer stays usable

const memory = {
  get(name) { try { return localStorage.getItem(name); } catch { return null; } },
  set(name, value) { try { localStorage.setItem(name, value); } catch { /* not saved */ } },
};
let store = null;
try { store = localStorage; } catch { /* storage is blocked */ }

/* ---------- words ---------- */

let lang = WORDS[memory.get('doorcount-lang')] ? memory.get('doorcount-lang') : /^pt/i.test(navigator.language) ? 'pt' : 'en';
const t = (key, values = {}) => WORDS[lang][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);

function speak() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  say(message.key, message.values, message.problem);
  render();
}
for (const b of document.querySelectorAll('[data-lang]')) {
  b.addEventListener('click', () => {
    lang = b.dataset.lang;
    memory.set('doorcount-lang', lang);
    speak();
  });
}

let message = { key: 'pretend' };
function say(key, values, problem = false) {
  message = { key, values, problem };
  $('mode').textContent = t(key, values);
  $('mode').classList.toggle('problem', problem);
}

/* ---------- the line ---------- */

// Kept as fractions of the picture's width and height, so it fits any camera.
const START = { a: { x: 0.5, y: 0.08 }, b: { x: 0.5, y: 0.94 }, flip: false };
let mark = structuredClone(START);
try {
  const saved = JSON.parse(memory.get('doorcount-line'));
  if ([saved.a.x, saved.a.y, saved.b.x, saved.b.y].every((n) => n >= 0 && n <= 1)) mark = { a: saved.a, b: saved.b, flip: !!saved.flip };
} catch { /* first visit */ }
let shape = 9 / 16; // height of the picture for a width of 1
const realLine = () => ({ a: { x: mark.a.x, y: mark.a.y * shape }, b: { x: mark.b.x, y: mark.b.y * shape } });

function placeLine() {
  for (const [grip, end] of [[$('gripA'), mark.a], [$('gripB'), mark.b]]) {
    grip.style.left = `${end.x * 100}%`;
    grip.style.top = `${end.y * 100}%`;
  }
  counter.setLine(realLine());
  counter.flip = mark.flip;
}
const saveLine = () => memory.set('doorcount-line', JSON.stringify(mark));
const between = (n) => Math.min(0.98, Math.max(0.02, n));

for (const [id, end] of [['gripA', 'a'], ['gripB', 'b']]) {
  const grip = $(id);
  const move = (x, y) => {
    const other = mark[end === 'a' ? 'b' : 'a'];
    const next = { x: between(x), y: between(y) };
    if (Math.hypot(next.x - other.x, (next.y - other.y) * shape) < 0.05) return; // too short to cross
    mark[end] = next;
    placeLine();
  };
  grip.addEventListener('pointerdown', (e) => grip.setPointerCapture(e.pointerId));
  grip.addEventListener('pointermove', (e) => {
    if (!grip.hasPointerCapture(e.pointerId)) return;
    const box = $('stage').getBoundingClientRect();
    move((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  });
  grip.addEventListener('pointerup', saveLine);
  grip.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(mark[end].x + step[0], mark[end].y + step[1]);
    saveLine();
  });
}
$('flip').addEventListener('click', () => {
  mark.flip = !mark.flip;
  counter.flip = mark.flip;
  saveLine();
});

/* ---------- counting ---------- */

const diary = new Diary(store);
let mode = 'pretend'; // pretend, camera or file
let run = 0; // goes up whenever the source changes, so old loops stop
let tracker = new Tracker();
let counter = new LineCounter(realLine());
let people = [];
let flash = 0;
let shown = { in: 0, out: 0 }; // for the drawing and for recordings, which are never saved
let hiddenAt = 0;
let awake = null;

function fresh() {
  run++;
  tracker = new Tracker();
  counter = new LineCounter(realLine());
  placeLine();
  people = [];
  shown = { in: 0, out: 0 };
  return run;
}

function count(boxes, now) {
  people = tracker.update(boxes, now);
  const crossed = counter.update(people, now);
  for (const { direction } of crossed) {
    if (mode === 'camera') diary.add(direction, new Date());
    else shown[direction]++;
    flash = performance.now();
    const tile = document.querySelector(`.big.${direction}`);
    tile.classList.remove('bump');
    void tile.offsetWidth;
    tile.classList.add('bump');
  }
  if (diary.failed && mode === 'camera') say('full', {}, true);
  if (crossed.length) render();
}

function fit(width, height) {
  shape = height / width;
  $('stage').style.aspectRatio = `${width} / ${height}`;
  placeLine();
}

function paint() {
  const width = Math.round($('stage').clientWidth * Math.min(devicePixelRatio, 2));
  const height = Math.round(width * shape);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  ctx.clearRect(0, 0, width, height);
  if (mode === 'pretend') door.draw(ctx, width, height);

  ctx.lineCap = 'round';
  for (const p of people) {
    ctx.strokeStyle = '#ffb000';
    ctx.lineWidth = width * 0.003;
    ctx.beginPath();
    ctx.roundRect(p.box.x * width, p.box.y * width, p.box.w * width, p.box.h * width, width * 0.008);
    ctx.stroke();
    ctx.fillStyle = '#ffb000';
    ctx.beginPath();
    ctx.arc(p.point.x * width, p.point.y * width, width * 0.006, 0, 7);
    ctx.fill();
  }

  const { a, b } = realLine();
  const hot = performance.now() - flash < 350;
  for (const [color, size] of [['#fff', 0.011], [hot ? '#0a7f4f' : '#1f3fd6', 0.006]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * size;
    ctx.beginPath();
    ctx.moveTo(a.x * width, a.y * width);
    ctx.lineTo(b.x * width, b.y * width);
    ctx.stroke();
  }
  // the way in
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  const side = mark.flip ? -1 : 1;
  const nx = ((b.y - a.y) / long) * side;
  const ny = (-(b.x - a.x) / long) * side;
  const x = ((a.x + b.x) / 2) * width;
  const y = ((a.y + b.y) / 2) * width;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(ny, nx));
  const s = width * 0.028;
  ctx.fillStyle = hot ? '#0a7f4f' : '#1f3fd6';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = width * 0.004;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const [px, py] of [[0, -0.35], [1, -0.35], [1, -0.85], [2.1, 0], [1, 0.85], [1, 0.35], [0, 0.35]]) ctx.lineTo(px * s, py * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* ---------- where the picture comes from ---------- */

const door = new PretendDoor();
const still = matchMedia('(prefers-reduced-motion: reduce)');

function pretend() {
  const mine = fresh();
  mode = 'pretend';
  let looked = 0;
  if (still.matches) for (let i = 0; i < 40; i++) door.step(i * 100); // a few people, standing still
  const tick = (now) => {
    if (run !== mine) return;
    if (!still.matches) {
      door.step(now);
      if (now - looked > 100) {
        looked = now;
        count(door.boxes(), now);
      }
    }
    paint();
    requestAnimationFrame(tick);
  };
  fit(16, 9);
  controls();
  say('pretend');
  render();
  requestAnimationFrame(tick);
}

function watch(mine, find, clock) {
  const look = () => {
    if (run !== mine) return;
    if (video.readyState >= 2 && video.videoWidth) {
      if (Math.abs(video.videoHeight / video.videoWidth - shape) > 0.001) fit(video.videoWidth, video.videoHeight);
      if (!video.paused) count(find(video), clock());
      paint();
    }
    setTimeout(look, PAUSE);
  };
  look();
}

function letGo() {
  for (const track of video.srcObject?.getTracks() || []) track.stop();
  video.srcObject = null;
  if (video.src) {
    URL.revokeObjectURL(video.src);
    video.removeAttribute('src');
    video.load();
  }
  awake?.release().catch(() => {});
  awake = null;
}

async function stayAwake() {
  try { awake = await navigator.wakeLock?.request('screen'); } catch { /* the screen may sleep */ }
}

function controls() {
  const real = mode !== 'pretend';
  $('stage').classList.toggle('pretending', !real);
  $('stage').classList.toggle('hiding', real && $('hide').checked);
  $('camera').hidden = mode === 'camera';
  $('file').hidden = mode === 'camera';
  $('stop').hidden = !real;
  $('hideBox').hidden = !real;
  $('which').hidden = mode !== 'camera' || $('which').options.length < 2;
}

async function ready(mine) {
  say('loading');
  for (const id of ['camera', 'file']) $(id).disabled = true;
  try {
    return await loadFinder();
  } catch (error) {
    console.error(error);
    if (run === mine) {
      letGo();
      pretend();
      say('broken', {}, true);
    }
    return null;
  } finally {
    for (const id of ['camera', 'file']) $(id).disabled = false;
  }
}

async function startCamera(again = false) {
  if (!navigator.mediaDevices?.getUserMedia) return say('insecure', {}, true);
  const mine = again ? run : fresh();
  if (!again) say('asking');
  let stream;
  try {
    const chosen = $('which').value || memory.get('doorcount-camera');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, ...(chosen ? { deviceId: { ideal: chosen } } : { facingMode: { ideal: 'environment' } }) },
    });
  } catch (error) {
    if (run !== mine) return;
    if (again) return setTimeout(() => run === mine && startCamera(true), 5000);
    pretend();
    return say({ NotAllowedError: 'denied', NotFoundError: 'missing', NotReadableError: 'busy' }[error.name] || 'missing', {}, true);
  }
  if (run !== mine) return stream.getTracks().forEach((track) => track.stop());
  letGo();
  mode = 'camera';
  video.srcObject = stream;
  const [track] = stream.getVideoTracks();
  track.addEventListener('ended', () => {
    if (run !== mine) return;
    say('lost', {}, true);
    startCamera(true);
  });
  await video.play().catch(() => {});
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  $('which').replaceChildren(...cameras.map((c, i) => new Option(c.label || `${t('which')} ${i + 1}`, c.deviceId, false, c.deviceId === track.getSettings().deviceId)));
  controls();
  render();
  const find = await ready(mine);
  if (!find || run !== mine) return;
  say('counting');
  stayAwake();
  if (!again) watch(mine, find, () => performance.now());
}

async function startFile(file) {
  const mine = fresh();
  letGo();
  mode = 'file';
  video.src = URL.createObjectURL(file);
  controls();
  render();
  const find = await ready(mine);
  if (!find || run !== mine) return;
  try {
    video.currentTime = 0;
    await video.play();
  } catch {
    if (run !== mine) return;
    letGo();
    pretend();
    return say('badFile', {}, true);
  }
  say('recording');
  video.onended = () => run === mine && say('finished');
  watch(mine, find, () => video.currentTime * 1000);
}

$('camera').addEventListener('click', () => startCamera());
$('file').addEventListener('click', () => $('picker').click());
$('picker').addEventListener('change', () => {
  const [file] = $('picker').files;
  $('picker').value = '';
  if (file) startFile(file);
});
$('stop').addEventListener('click', () => {
  letGo();
  pretend();
});
$('which').addEventListener('change', () => {
  memory.set('doorcount-camera', $('which').value);
  startCamera();
});
$('hide').addEventListener('change', controls);

document.addEventListener('visibilitychange', () => {
  if (mode !== 'camera') return;
  if (document.hidden) {
    hiddenAt = Date.now();
  } else {
    const minutes = Math.round((Date.now() - hiddenAt) / 60000);
    if (hiddenAt && minutes >= 1) say('paused', { m: minutes }, true);
    stayAwake();
  }
});

/* ---------- the numbers ---------- */

function render() {
  const now = new Date();
  const live = mode === 'camera';
  const today = diary.day(now);
  const totals = live ? today : { ...shown, inside: Math.max(0, shown.in - shown.out) };
  for (const key of ['in', 'out', 'inside']) $(key).textContent = totals[key].toLocaleString(lang);

  const any = live || Object.keys(diary.days).length > 0;
  $('empty').hidden = any;
  for (const id of ['hours', 'week', 'weekTitle', 'tools']) $(id).hidden = !any;
  if (!any) return;

  const busy = today.hours.in.flatMap((n, h) => (n ? [h] : []));
  const first = Math.min(8, ...busy);
  const last = Math.max(18, ...busy);
  const most = Math.max(1, ...today.hours.in);
  $('hours').replaceChildren(...Array.from({ length: last - first + 1 }, (_, i) => {
    const h = first + i;
    const n = today.hours.in[h];
    const item = document.createElement('li');
    item.setAttribute('aria-label', t('hour', { h, n }));
    const label = document.createElement('b');
    label.textContent = n || '';
    const bar = document.createElement('i');
    bar.style.height = `${(n / most) * 170}px`;
    const hour = document.createElement('small');
    hour.textContent = h;
    item.append(label, bar, hour);
    return item;
  }));
  $('week').replaceChildren(...diary.recent(now).map((day) => {
    const item = document.createElement('li');
    const n = document.createElement('b');
    n.textContent = day.in.toLocaleString(lang);
    const name = document.createElement('span');
    name.textContent = day.date.toLocaleDateString(lang === 'en' ? 'en-GB' : 'pt-PT', { weekday: 'short', day: 'numeric', month: 'short' });
    item.append(n, name);
    return item;
  }));
}

$('csv').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([diary.csv()], { type: 'text/csv' }));
  link.download = 'doorcount.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
let sure = 0;
$('clear').addEventListener('click', () => {
  clearTimeout(sure);
  if ($('clear').dataset.sure) {
    diary.clearDay(new Date());
    render();
  } else {
    $('clear').dataset.sure = '1';
    $('clear').textContent = t('clearSure');
    sure = setTimeout(calm, 4000);
    return;
  }
  calm();
});
function calm() {
  delete $('clear').dataset.sure;
  $('clear').textContent = t('clear');
}

setInterval(render, 30000); // so a new day starts at midnight
pretend();
speak();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
