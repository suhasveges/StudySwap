// Settings > Profile > Profile photo: pick a photo, adjust it, save it.
//
// How it works, in plain words:
//   1. You pick a photo. It stays in your browser (nothing is uploaded yet).
//   2. The editor shows it behind a circle. You can drag it (or use the arrow keys),
//      zoom (slider, mouse wheel, pinch, or + and -), turn it 90° left or right,
//      and tilt it a little with the Tilt slider.
//   3. Save: the part inside the circle is cut out and shrunk to a 256 x 256 JPEG
//      (about 20 to 40 KB). That small picture is saved as text in Firestore at
//      profilePhotos/{your id}. (Firebase Storage would need a paid plan, so we don't use it.)
// Who can see it is your choice in Settings > Privacy (see firestore.rules).
// settings-account.js calls initPhoto() once your account has loaded.
import { savePhoto } from './profile-data.js';

const S = window.StudySwapSettings;   // from js/settings.js (toast, ask, setPhoto)
const $ = (id) => document.getElementById(id);

const OUT = 256;                 // saved photo: 256 x 256 pixels
const MAX_CHARS = 140000;        // saved text must stay under the 150000 limit in firestore.rules
const MAX_FILE = 20 * 1024 * 1024;
const MAX_SIDE = 1600;           // very big photos are shrunk to this first (saves memory)
const STAGE = 240;               // editor size, in CSS pixels
const HOLE = 200;                // the circle inside the editor (diameter)
const MIN_ZOOM = 1, MAX_ZOOM = 4;
const START = { x: 0, y: 0, zoom: 1, quarter: 0, tilt: 0 };   // x, y = how far the photo is moved

let me = null;
let photo = '';                  // the saved photo ('' = none)
let last = null;                 // { source, st } of the last saved edit, so "Adjust" stays sharp
let source = null;               // canvas with the photo being edited
let st = { ...START };
let saving = false;

const dlg = $('photo-dialog');
const canvas = $('crop-canvas');
const ctx = canvas.getContext('2d');
const zoomIn = $('crop-zoom');
const tiltIn = $('crop-tilt');
const err = $('photo-err');
const fileIn = $('photo-file');

// ---------- Geometry ----------
const angle = () => (st.quarter * 90 + st.tilt) * Math.PI / 180;
// At zoom 1 the photo's shorter side just fills the circle, whatever the angle
// (a circle looks the same however you turn it).
const scale = () => (HOLE / Math.min(source.width, source.height)) * st.zoom;

// Keep the circle fully covered by the photo (no empty corners inside the circle).
function clamp() {
  const s = scale(), a = angle(), c = Math.cos(a), n = Math.sin(a);
  const limX = Math.max(0, (source.width * s - HOLE) / 2);
  const limY = Math.max(0, (source.height * s - HOLE) / 2);
  // where the circle's center is, measured along the photo's own (turned) sides
  let u = -st.x * c - st.y * n;
  let v = st.x * n - st.y * c;
  u = Math.max(-limX, Math.min(limX, u));
  v = Math.max(-limY, Math.min(limY, v));
  st.x = -(u * c - v * n);
  st.y = -(u * n + v * c);
}

// Draw the photo the way it's set up now. k = target pixels per editor pixel.
function paint(g, size, k) {
  g.save();
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  g.translate(size / 2 + st.x * k, size / 2 + st.y * k);
  g.rotate(angle());
  g.scale(scale() * k, scale() * k);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, -source.width / 2, -source.height / 2);
  g.restore();
}

function draw() {
  if (!source) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const size = Math.round(STAGE * dpr);
  if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
  paint(ctx, size, dpr);
  // Darken everything outside the circle, then outline the circle
  const r = (HOLE / 2) * dpr, mid = size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  ctx.arc(mid, mid, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 16, 40, .6)';
  ctx.fill('evenodd');
  ctx.beginPath();
  ctx.arc(mid, mid, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2 * dpr;
  ctx.stroke();
  ctx.restore();
}
let frame = 0;
const redraw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };

// ---------- Changes (all keep the circle covered) ----------
function update() {
  clamp();
  zoomIn.value = st.zoom;
  tiltIn.value = st.tilt;
  $('crop-tilt-out').textContent = st.tilt + '°';
  redraw();
}
// Zoom around the circle's center (the spot in the middle stays in the middle)
function setZoom(z) {
  z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  const k = z / st.zoom;
  st.x *= k; st.y *= k; st.zoom = z;
  update();
}
// Turn around the circle's center
function setAngle(quarter, tilt) {
  const before = angle();
  st.quarter = ((quarter % 4) + 4) % 4;
  st.tilt = Math.max(-45, Math.min(45, Math.round(tilt)));
  const d = angle() - before, c = Math.cos(d), n = Math.sin(d);
  const x = st.x * c - st.y * n, y = st.x * n + st.y * c;
  st.x = x; st.y = y;
  update();
}
function move(dx, dy) { st.x += dx; st.y += dy; update(); }

// ---------- Mouse, touch and pen: drag to move, pinch or wheel to zoom ----------
const pointers = new Map();
let pinch = 0;
const toStage = () => STAGE / (canvas.getBoundingClientRect().width || STAGE);   // screen px -> editor px
const gap = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) pinch = gap();
  canvas.classList.add('is-dragging');
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const k = toStage();
  if (pointers.size === 1) {
    st.x += (e.clientX - p.x) * k;
    st.y += (e.clientY - p.y) * k;
    p.x = e.clientX; p.y = e.clientY;
    update();
    return;
  }
  p.x = e.clientX; p.y = e.clientY;
  const now = gap();
  if (pinch) setZoom(st.zoom * now / pinch);
  pinch = now;
});
const lift = (e) => {
  pointers.delete(e.pointerId);
  pinch = pointers.size === 2 ? gap() : 0;
  if (!pointers.size) canvas.classList.remove('is-dragging');
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  setZoom(st.zoom * Math.exp(-e.deltaY * 0.0015));
}, { passive: false });

// Keyboard: arrows move (Shift = bigger steps), + and - zoom
canvas.addEventListener('keydown', (e) => {
  const step = e.shiftKey ? 20 : 5;
  const keys = {
    ArrowLeft: () => move(-step, 0), ArrowRight: () => move(step, 0),
    ArrowUp: () => move(0, -step), ArrowDown: () => move(0, step),
    '+': () => setZoom(st.zoom * 1.1), '=': () => setZoom(st.zoom * 1.1), '-': () => setZoom(st.zoom / 1.1)
  };
  if (!keys[e.key]) return;
  e.preventDefault();
  keys[e.key]();
});

zoomIn.addEventListener('input', () => setZoom(+zoomIn.value));
tiltIn.addEventListener('input', () => setAngle(st.quarter, +tiltIn.value));
$('crop-left').addEventListener('click', () => setAngle(st.quarter - 1, st.tilt));
$('crop-right').addEventListener('click', () => setAngle(st.quarter + 1, st.tilt));
$('crop-reset').addEventListener('click', () => { st = { ...START }; update(); });

// ---------- Opening a photo ----------
function loadImage(src) {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = bad;
    img.src = src;
  });
}
// Copy the picture onto a canvas (shrunk if it's huge). Phones' sideways photos come out upright.
function toCanvas(img) {
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function openEditor(src, state) {
  source = src;
  st = { ...(state || START) };
  err.textContent = '';
  update();
  draw();
  dlg.showModal();
  canvas.focus();
}

fileIn.addEventListener('change', async () => {
  const file = fileIn.files && fileIn.files[0];
  fileIn.value = '';   // so picking the same file again still works
  if (!file) return;
  if (!/^image\//.test(file.type)) { S.toast('That isn’t a photo. Pick a JPG or PNG.', 'error'); return; }
  if (file.size > MAX_FILE) { S.toast('That photo is too big (over 20 MB). Pick a smaller one.', 'error'); return; }
  const url = URL.createObjectURL(file);
  try {
    openEditor(toCanvas(await loadImage(url)));
  } catch (e) {
    S.toast('That photo couldn’t be opened. Try a JPG or PNG.', 'error');
  } finally {
    URL.revokeObjectURL(url);
  }
});

$('photo-pick').addEventListener('click', () => fileIn.click());
$('photo-adjust').addEventListener('click', async () => {
  if (last) { openEditor(last.source, last.st); return; }
  // Photo saved in an earlier visit: adjust the saved (small) version
  try { openEditor(toCanvas(await loadImage(photo))); }
  catch (e) { S.toast('Couldn’t open your photo. Try uploading it again.', 'error'); }
});
$('photo-cancel').addEventListener('click', () => dlg.close());

// ---------- Save / remove ----------
const visNow = () => {
  const r = document.querySelector('#set-privacy input[name="photoVis"]:checked');
  return r ? r.value : 'connections';
};

function show(newPhoto) {
  photo = newPhoto || '';
  $('photo-pick').textContent = photo ? 'Change photo' : 'Upload photo';
  $('photo-adjust').hidden = !photo;
  $('photo-remove').hidden = !photo;
  $('photo-status').textContent = photo
    ? 'This is your profile photo. You can adjust it, change it or remove it any time.'
    : 'Upload a photo, then move, zoom or turn it to fit the circle. Keep it school-friendly: a clear photo of you, nothing else.';
  S.setPhoto(photo);   // Settings preview
  document.dispatchEvent(new CustomEvent('studyswap:photo', { detail: photo }));   // header avatars (js/auth-guard.js)
}

$('photo-save').addEventListener('click', async () => {
  if (saving || !source) return;
  const out = document.createElement('canvas');
  out.width = OUT; out.height = OUT;
  paint(out.getContext('2d'), OUT, OUT / HOLE);
  let q = 0.88, data = '';
  do { data = out.toDataURL('image/jpeg', q); q -= 0.1; } while (data.length > MAX_CHARS && q > 0.3);
  if (data.length > MAX_CHARS || !data.startsWith('data:image/jpeg')) {
    err.textContent = 'This photo couldn’t be made small enough. Try a different one.';
    return;
  }
  saving = true;
  const btn = $('photo-save');
  btn.disabled = true;
  btn.textContent = 'Saving…';
  try {
    await savePhoto(me, data, visNow());
    last = { source, st: { ...st } };
    show(data);
    dlg.close();
    S.toast('Profile photo saved.', 'success');
  } catch (e) {
    console.error(e);
    err.textContent = 'Couldn’t save your photo. Check your internet connection and try again.';
  } finally {
    saving = false;
    btn.disabled = false;
    btn.textContent = 'Save photo';
  }
});

$('photo-remove').addEventListener('click', async () => {
  const ok = await S.ask({ title: 'Remove your photo?', body: 'Your colored initials will show instead.', yes: 'Remove', danger: true });
  if (!ok) { $('photo-remove').focus(); return; }
  try {
    await savePhoto(me, '', visNow());
    last = null;
    show('');
    $('photo-pick').focus();
    S.toast('Photo removed.', 'success');
  } catch (e) {
    console.error(e);
    S.toast('Couldn’t remove your photo. Check your internet connection and try again.', 'error');
  }
});

// Called by js/settings-account.js once your account has loaded.
export function initPhoto(who, saved) {
  me = who;
  show(saved);
  $('photo-pick').disabled = false;
}
