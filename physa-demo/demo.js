"use strict";
// A reduced Physa: the ribbon only. A sine drives one simulated memristor, and the
// ribbon sets its pitch (left to right) and how hard it is driven (top to bottom).
// The worklet in vendor/ is a stamped copy of Physa's, so the sound is Physa's.

const LUTN = 1024;
const RIB = { base: 36, oct: 4 };   // four octaves from C2, as on Physa's ribbon
const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const VEL_DEPTH = 0.7;              // Physa's default velocity depth
const IDLE_SUSPEND_MS = 1500;       // after a release, let the tail ring, then stop the audio thread

// M(q) in ohms over charge q in -1..1, as in Physa's presets.
const CURVES = {
  flat: () => 1200,
  drift: q => 100 * ((q + 1) / 2) + 8000 * (1 - (q + 1) / 2),
  periodic: q => 1200 + 1000 * Math.sin(9 * Math.PI * q),
  switch: q => (q < 0 ? 7000 : 400),
  well: q => 8000 - 7700 * Math.exp(-30 * q * q),
};

const $ = id => document.getElementById(id);
const ribbon = $("ribbon"), loop = $("loop");
let ctx = null, node = null, starting = null, idleTimer = 0;
let loopV = null, loopI = null;
let midi = 60, drive = 0.6, sounding = false, frame = 0;

function lut(name) {
  const f = CURVES[name], table = new Float32Array(LUTN);
  for (let i = 0; i < LUTN; i++) table[i] = Math.max(20, f(-1 + 2 * i / (LUTN - 1)));
  return table;
}

// Physa's synth defaults: one element, no wear, auto level on, so the curve and the
// drive change the timbre and not the loudness.
const SETTINGS = { mu: 1e6, tau: Math.pow(10, 0.3), edge: 0, amp: 1, auto: 1, capF: 0, thalf: 0,
  N: 1, spread: 0, rein: 0, glide: 0, vOn: 0 };

function start() {
  if (!starting) starting = (async () => {
    ctx = new AudioContext();
    await ctx.audioWorklet.addModule("vendor/physa-worklet.js?v=2");
    node = new AudioWorkletNode(ctx, "physa", {
      numberOfInputs: 1, outputChannelCount: [1],
      processorOptions: { lut: lut($("curve").value), ...SETTINGS },
    });
    node.port.onmessage = e => { if (e.data.lv) { loopV = e.data.lv; loopI = e.data.li; } };
    const out = ctx.createGain();
    out.gain.value = 0.4;
    node.connect(out).connect(ctx.destination);
  })();
  return starting;
}

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const name = m => { const r = Math.round(m); return NOTES[(r % 12 + 12) % 12] + (Math.floor(r / 12) - 1); };

async function sound() {
  clearTimeout(idleTimer);
  try {
    await start();
    if (ctx.state !== "running") await ctx.resume();
  } catch (error) {
    $("status").textContent = "Audio could not start: " + error.message;
    return;
  }
  if (!sounding) return;
  node.port.postMessage({ noteOn: hz(midi), vel: 1 + VEL_DEPTH * (drive - 1) });
  report();
  wake();
}

function release() {
  if (!sounding) return;
  sounding = false;
  node?.port.postMessage({ noteOff: 1 });
  report();
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (!sounding) ctx?.suspend(); }, IDLE_SUSPEND_MS);
  wake();
}

function report() {
  const text = `${name(midi)}, ${Math.round(hz(midi))} Hz, drive ${Math.round(drive * 100)}%`;
  ribbon.setAttribute("aria-valuenow", String(Math.round(midi)));
  ribbon.setAttribute("aria-valuetext", sounding ? text : name(midi) + ", silent");
  $("status").textContent = sounding ? "Sounding: " + text + "." : "Silent.";
}

/* ---- ribbon input ---- */
const PAD = 14;
function place(e) {
  const r = ribbon.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (e.clientX - r.left - PAD) / Math.max(1, r.width - PAD * 2)));
  const y = Math.min(1, Math.max(0, (e.clientY - r.top) / Math.max(1, r.height)));
  midi = RIB.base + x * RIB.oct * 12;
  drive = Math.max(0.15, y);
}
let pointer = null;
ribbon.addEventListener("pointerdown", e => {
  e.preventDefault();
  ribbon.focus();
  try { ribbon.setPointerCapture(e.pointerId); } catch (_) {}
  pointer = e.pointerId;
  place(e);
  sounding = true;
  sound();
});
ribbon.addEventListener("pointermove", e => {
  if (e.pointerId !== pointer || !sounding) return;
  place(e);
  sound();
});
for (const type of ["pointerup", "pointercancel"]) {
  ribbon.addEventListener(type, e => { if (e.pointerId === pointer) { pointer = null; release(); } });
}

// Keyboard: Space or Enter holds a note; arrows move a semitone or a step of drive.
ribbon.addEventListener("keydown", e => {
  const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] };
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    if (e.repeat || sounding) return;
    sounding = true;
    sound();
  } else if (steps[e.key]) {
    e.preventDefault();
    const [dm, dv] = steps[e.key];
    midi = Math.min(RIB.base + RIB.oct * 12, Math.max(RIB.base, Math.round(midi) + dm));
    drive = Math.min(1, Math.max(0.15, drive + dv));
    if (sounding) sound(); else { report(); wake(); }
  }
});
ribbon.addEventListener("keyup", e => { if (e.key === " " || e.key === "Enter") release(); });
ribbon.addEventListener("blur", () => { if (pointer === null) release(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { pointer = null; release(); } });

$("curve").addEventListener("change", () => node?.port.postMessage({ lut: lut($("curve").value) }));

/* ---- drawing ---- */
function fit(canvas) {
  const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { g: canvas.getContext("2d"), w, h, d };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function drawRibbon(css) {
  const { g, w, h, d } = fit(ribbon);
  g.fillStyle = css.getPropertyValue("--plate").trim();
  g.fillRect(0, 0, w, h);
  const pad = PAD * d, top = h * 0.16, strip = h * 0.6;
  const grad = g.createLinearGradient(pad, 0, w - pad, 0);
  grad.addColorStop(0, "#53405f"); grad.addColorStop(0.28, "#d58bab");
  grad.addColorStop(0.56, "#d6df8a"); grad.addColorStop(1, "#72c9b3");
  g.fillStyle = grad;
  roundRect(g, pad, top, w - pad * 2, strip, strip / 2);
  g.fill();
  g.font = `${11 * d}px "Syne Mono", ui-monospace, monospace`;
  g.lineWidth = d;
  for (let o = 0; o <= RIB.oct; o++) {
    const x = pad + o / RIB.oct * (w - pad * 2);
    if (o > 0 && o < RIB.oct) {
      g.strokeStyle = "rgba(25,48,35,.36)";
      g.beginPath(); g.moveTo(x, top); g.lineTo(x, top + strip); g.stroke();
    }
    g.fillStyle = "#f4edca";
    g.fillText(name(RIB.base + o * 12), Math.min(w - 30 * d, x + 4 * d), h - 7 * d);
  }
  if (sounding) {
    const x = pad + (midi - RIB.base) / (RIB.oct * 12) * (w - pad * 2), y = drive * h;
    g.strokeStyle = "#f7f0cc"; g.lineWidth = 2 * d;
    g.beginPath(); g.moveTo(x, top - 6 * d); g.lineTo(x, top + strip + 6 * d); g.stroke();
    g.fillStyle = css.getPropertyValue("--flesh").trim();
    g.beginPath(); g.arc(x, Math.min(top + strip, Math.max(top, y)), 7 * d, 0, Math.PI * 2); g.fill();
  }
}

function drawLoop(css) {
  const { g, w, h, d } = fit(loop);
  g.fillStyle = css.getPropertyValue("--plate").trim();
  g.fillRect(0, 0, w, h);
  g.strokeStyle = css.getPropertyValue("--edge").trim();
  g.lineWidth = d;
  g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  if (!loopV) return;
  let vm = 1e-9, im = 1e-9;
  for (let k = 0; k < loopV.length; k++) { vm = Math.max(vm, Math.abs(loopV[k])); im = Math.max(im, Math.abs(loopI[k])); }
  const sx = 0.44 * w / vm, sy = 0.42 * h / im;
  g.strokeStyle = "hsl(165 55% 62%)";
  g.lineWidth = 1.8 * d;
  g.beginPath();
  for (let k = 0; k <= loopV.length; k++) {
    const j = k % loopV.length, x = w / 2 + loopV[j] * sx, y = h / 2 - loopI[j] * sy;
    k ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
}

// Frames run only while a note sounds or its tail rings, so an idle page costs nothing.
let until = 0;
function wake() {
  until = performance.now() + IDLE_SUSPEND_MS;
  if (!frame) frame = requestAnimationFrame(draw);
}
function draw() {
  const css = getComputedStyle(document.documentElement);
  drawRibbon(css);
  drawLoop(css);
  frame = sounding || performance.now() < until ? requestAnimationFrame(draw) : 0;
}
new ResizeObserver(() => { if (!frame) draw(); }).observe(document.body);

window.__physaDemo = { getState: () => ({ sounding, midi, drive, ctx: ctx?.state ?? "none", loop: !!loopV }) };
