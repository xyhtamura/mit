"use strict";
// A reduced Gliese: four planets, three sounds. The presets, the ray tracer, and
// the impulse-response builder are a stamped copy of the full tool's code in
// vendor/gliese-engine.js; this file only picks a planet, convolves a sound with
// its echoes, and draws them: the planet's rays in 3D and the echoes on a timeline.

// 4.4 s from 84-Lead Vocal 1-180516_0254.wav in F:/Eggs2/Collapse/Recorded (3.4 s to 7.8 s).
const VOICE = "../media/samples/collapse-vocal.flac";
const PEAK = 0.7;            // every version is played at the same peak, so the choice is about echoes, not level
const MAX_DELAY_S = 2;       // buildImpulseResponse drops echoes later than this
const WORLD_KEYS = ["r0", "a", "b", "C2", "C3", "peak", "refl"];
const SIM_KEYS = ["targetFirstMs", "mix", "rays", "steps", "dt"];
const NAMES = { earth: "Earth SOFAR", gliese: "Gliese 581g", kepler: "Kepler 186f", chaotic: "HD 189733b" };

const $ = id => document.getElementById(id);
const canvas = $("taps");
const globe = $("planet");

// The full tool's defaults: the source sits on the channel axis and the listener
// is a small sphere 115 degrees around the same shell.
const world = {}, simConfig = {};
const sourcePos = { x: 1.0, y: 0.0, z: 0.0 };
const recvPos = { x: -0.42, y: 0.91, z: 0.0 };
const recvRadius = 0.12;
const engine = createGlieseEngine(world, simConfig, sourcePos, recvPos, recvRadius);

const state = { planet: "gliese", sound: "pluck", monitor: "wet" };
const planets = new Map();   // key -> { raw, taps, mix, ms, ir }
const renders = new Map();   // "planet/sound" -> { wet, dry, wetGain, dryGain }
let voice = null;            // Float32Array, decoded on first use
let ctx = null, node = null, playing = false, job = 0;

function setStatus(text) { $("status").textContent = text; }

function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

// The tracer and the builder read the shared world, so a planet's numbers are
// copied in before either runs.
function select(key) {
  const preset = PRESETS[key];
  for (const k of WORLD_KEYS) world[k] = preset[k];
  for (const k of SIM_KEYS) simConfig[k] = preset[k];
}

// Trace the planet once and keep its echoes. This needs no audio context, so the
// page can show the first planet before anything is pressed.
function planet(key) {
  if (planets.has(key)) return planets.get(key);
  select(key);
  const trace = engine.runVerletTrace(simConfig.rays, simConfig.steps, simConfig.dt);
  if (!trace.taps.length) throw new Error("no ray reached the listener on this planet");
  // The same scaling the builder applies: the first arrival lands on targetFirstMs.
  const minL = Math.min(...trace.taps.map(t => t.L));
  const taps = trace.taps
    .map(t => ({ s: t.L * (simConfig.targetFirstMs / 1000 / minL), gain: t.gain }))
    .filter(t => t.s <= MAX_DELAY_S)
    .sort((a, b) => a.s - b.s);
  // The 40 sampled ray paths and the three shells are kept for the planet view;
  // the full wavefront record is dropped.
  const entry = { raw: trace.taps, taps, mix: simConfig.mix, ms: simConfig.targetFirstMs, ir: null,
                  paths: trace.visTraj, shells: { a: world.a, r0: world.r0, b: world.b } };
  planets.set(key, entry);
  return entry;
}

function impulseResponse(key, fs) {
  const p = planet(key);
  if (!p.ir || p.irRate !== fs) {
    select(key);
    p.ir = engine.buildImpulseResponse(p.raw, fs);
    p.irRate = fs;
  }
  return p.ir;
}

async function dryFor(sound) {
  const c = audio(), fs = c.sampleRate;
  if (sound === "pluck") return engine.buildDryPluckSignal(fs);
  if (sound === "click") return engine.buildDryClickSignal(fs);
  if (!voice) {
    const response = await fetch(VOICE);
    const decoded = await c.decodeAudioData(await response.arrayBuffer());
    voice = decoded.getChannelData(0).slice();
  }
  return voice;
}

function peakOf(data) {
  let m = 1e-9;
  for (let i = 0; i < data.length; i++) m = Math.max(m, Math.abs(data[i]));
  return m;
}

// The full tool's offline pipeline: the dry sound, plus the sound through the
// echoes, mixed at the planet's own wet level.
async function render(planetKey, sound) {
  const key = planetKey + "/" + sound;
  if (renders.has(key)) return renders.get(key);
  const p = planet(planetKey);
  const fs = audio().sampleRate;
  const ir = impulseResponse(planetKey, fs);
  const dryData = await dryFor(sound);
  const length = dryData.length + ir.length;
  const off = new OfflineAudioContext(1, length, fs);
  const src = off.createBufferSource();
  const dryBuf = off.createBuffer(1, dryData.length, fs);
  dryBuf.copyToChannel(dryData, 0);
  src.buffer = dryBuf;
  const conv = off.createConvolver();
  const irBuf = off.createBuffer(1, ir.length, fs);
  irBuf.copyToChannel(ir, 0);
  conv.buffer = irBuf;
  conv.normalize = false;
  const dryGain = off.createGain(), wetGain = off.createGain();
  dryGain.gain.value = 1 - p.mix;
  wetGain.gain.value = p.mix * 1.5;
  src.connect(dryGain).connect(off.destination);
  src.connect(conv).connect(wetGain).connect(off.destination);
  src.start(0);
  const wet = await off.startRendering();
  const entry = {
    wet,
    dry: dryBuf,
    wetGain: PEAK / peakOf(wet.getChannelData(0)),
    dryGain: PEAK / peakOf(dryData),
  };
  renders.set(key, entry);
  return entry;
}

function stopNode() {
  if (node) { node.onended = null; try { node.stop(); } catch {} node.disconnect(); node = null; }
  playing = false;
  button();
}

function button() {
  $("play").textContent = playing ? "Stop" : "Play";
  $("play").setAttribute("aria-pressed", String(playing));
}

async function start() {
  const mine = ++job;
  stopNode();
  $("play").disabled = true;
  setStatus("Tracing rays.");
  await new Promise(requestAnimationFrame); // let the status paint before the trace blocks
  let r;
  try {
    planet(state.planet);
    draw();
    drawPlanet();
    describe();
    setStatus(state.sound === "voice" && !voice ? "Loading the voice." : "Convolving.");
    r = await render(state.planet, state.sound);
  } catch (error) {
    $("play").disabled = false;
    setStatus("Could not render this planet: " + error.message);
    return;
  }
  if (mine !== job) return;
  $("play").disabled = false;
  describe();
  const c = audio();
  await c.resume();
  const wet = state.monitor === "wet";
  node = c.createBufferSource();
  node.buffer = wet ? r.wet : r.dry;
  const gain = c.createGain();
  gain.gain.value = wet ? r.wetGain : r.dryGain;
  node.connect(gain).connect(c.destination);
  node.onended = () => { node = null; playing = false; button(); };
  node.start();
  playing = true;
  button();
}

function describe() {
  const p = planets.get(state.planet);
  if (!p) return;
  const last = p.taps[p.taps.length - 1].s;
  const span = last >= 1 ? `${last.toFixed(2)} s` : `${Math.round(last * 1000)} ms`;
  const heard = state.monitor === "wet" ? "with" : "without";
  setStatus(`${NAMES[state.planet]}: ${p.taps.length} echoes, the first at ${Math.round(p.ms)} ms and the last at ${span}. Playing ${heard} the planet.`);
}

function fit() {
  const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { g: canvas.getContext("2d"), w, h, d };
}

function draw() {
  const { g, w, h, d } = fit();
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  g.fillStyle = css("--deep");
  g.fillRect(0, 0, w, h);
  const p = planets.get(state.planet);
  if (!p) return;
  const left = 14 * d, right = 14 * d, top = 14 * d, bottom = 28 * d;
  const last = p.taps[p.taps.length - 1].s;
  const span = Math.max(0.5, Math.ceil(last * 4) / 4);
  const x = s => left + (s / span) * (w - left - right);
  const peak = Math.max(...p.taps.map(t => Math.abs(t.gain)));
  const base = h - bottom;

  g.font = `${11 * d}px "Syne Mono", ui-monospace, monospace`;
  g.fillStyle = css("--dim");
  g.strokeStyle = css("--line");
  g.lineWidth = d;
  g.textBaseline = "top";
  const step = span > 1.25 ? 0.5 : 0.25;
  for (let s = 0; s <= span + 1e-6; s += step) {
    g.beginPath(); g.moveTo(x(s), base); g.lineTo(x(s), base + 5 * d); g.stroke();
    g.textAlign = s === 0 ? "left" : s >= span - 1e-6 ? "right" : "center";
    g.fillText(s === 0 ? "0" : `${s} s`, x(s), base + 8 * d);
  }
  g.beginPath(); g.moveTo(left, base); g.lineTo(w - right, base); g.stroke();

  // Taps overlap in a dense planet, so each is a thin translucent stem.
  g.lineWidth = Math.max(1, 1.6 * d);
  for (const t of p.taps) {
    const hgt = (Math.abs(t.gain) / peak) * (base - top);
    g.strokeStyle = t.gain >= 0 ? "hsl(45 90% 55% / .75)" : "hsl(165 85% 50% / .75)";
    g.beginPath(); g.moveTo(x(t.s), base); g.lineTo(x(t.s), base - hgt); g.stroke();
  }
  // The first arrival, where the sound is placed on the planet's clock.
  g.strokeStyle = css("--lime");
  g.lineWidth = d;
  g.setLineDash([3 * d, 3 * d]);
  g.beginPath(); g.moveTo(x(p.taps[0].s), top); g.lineTo(x(p.taps[0].s), base); g.stroke();
  g.setLineDash([]);
}

function press(group, attr, value) {
  for (const b of group.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset[attr] === value));
}

$("planets").addEventListener("click", e => {
  const b = e.target.closest("button[data-planet]");
  if (!b) return;
  state.planet = b.dataset.planet;
  press($("planets"), "planet", state.planet);
  start();
});
$("sounds").addEventListener("click", e => {
  const b = e.target.closest("button[data-sound]");
  if (!b) return;
  state.sound = b.dataset.sound;
  press($("sounds"), "sound", state.sound);
  start();
});
$("play").addEventListener("click", () => { if (playing) { ++job; stopNode(); } else start(); });
for (const [id, mode] of [["wet", "wet"], ["dry", "dry"]]) {
  $(id).addEventListener("click", () => {
    state.monitor = mode;
    $("wet").setAttribute("aria-pressed", String(mode === "wet"));
    $("dry").setAttribute("aria-pressed", String(mode === "dry"));
    start();
  });
}
addEventListener("resize", () => { draw(); drawPlanet(); });

// The planet view, as in the full console: an orthographic camera at the same
// starting angle, the core, the channel axis (dashed) and the outer boundary as
// wireframe spheres, the sampled rays coloured purple to aquamarine by index, the
// source in lime and the listener as a ring. It turns at the full tool's 0.003
// rad per frame while it is on screen, unless reduced motion is set; dragging
// turns it by hand and stops the turning.
const view = { lat: 22 * Math.PI / 180, azi: 35 * Math.PI / 180, turning: !matchMedia("(prefers-reduced-motion: reduce)").matches };
let onScreen = false, frame = 0, drag = null;

function fitGlobe() {
  const r = globe.getBoundingClientRect(), d = devicePixelRatio || 1;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (globe.width !== w || globe.height !== h) { globe.width = w; globe.height = h; }
  return { g: globe.getContext("2d"), w, h, d };
}

function drawPlanet() {
  const { g, w, h, d } = fitGlobe();
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  g.fillStyle = css("--deep");
  g.fillRect(0, 0, w, h);
  const p = planets.get(state.planet);
  if (!p || !w || !h) return;
  const zoom = 0.45 * Math.min(w, h) / p.shells.b;
  const ca = Math.cos(view.azi), sa = Math.sin(view.azi), ce = Math.cos(view.lat), se = Math.sin(view.lat);
  const cx = w / 2, cy = h / 2;
  const sx = (x, z) => cx + (x * ca - z * sa) * zoom;
  const sy = (x, y, z) => cy - (y * ce - (x * sa + z * ca) * se) * zoom;

  function sphere(R, color, dash) {
    g.strokeStyle = color; g.lineWidth = 0.7 * d; g.setLineDash(dash.map(v => v * d));
    for (const la of [0, -Math.PI / 4, Math.PI / 4]) {
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const th = i / 60 * 2 * Math.PI, x = R * Math.cos(la) * Math.cos(th), y = R * Math.cos(la) * Math.sin(th), z = R * Math.sin(la);
        i ? g.lineTo(sx(x, z), sy(x, y, z)) : g.moveTo(sx(x, z), sy(x, y, z));
      }
      g.stroke();
    }
    for (const lo of [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4]) {
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const ph = i / 60 * 2 * Math.PI, x = R * Math.cos(ph) * Math.cos(lo), y = R * Math.sin(ph), z = R * Math.cos(ph) * Math.sin(lo);
        i ? g.lineTo(sx(x, z), sy(x, y, z)) : g.moveTo(sx(x, z), sy(x, y, z));
      }
      g.stroke();
    }
    g.setLineDash([]);
  }
  sphere(p.shells.b, "hsl(285 60% 60% / .22)", []);
  sphere(p.shells.r0, "hsl(165 85% 50% / .45)", [4, 4]);
  sphere(p.shells.a, "hsl(84 60% 55% / .22)", []);

  g.lineWidth = 0.8 * d;
  p.paths.forEach((path, i) => {
    g.strokeStyle = `hsl(${285 - i / p.paths.length * 120} 80% 60% / .34)`;
    g.beginPath();
    for (let s = 0; s < path.length; s += 3) {
      const x = path[s], y = path[s + 1], z = path[s + 2];
      s ? g.lineTo(sx(x, z), sy(x, y, z)) : g.moveTo(sx(x, z), sy(x, y, z));
    }
    g.stroke();
  });

  g.fillStyle = css("--lime");
  g.beginPath(); g.arc(sx(sourcePos.x, sourcePos.z), sy(sourcePos.x, sourcePos.y, sourcePos.z), 4.5 * d, 0, 2 * Math.PI); g.fill();
  g.strokeStyle = css("--coral"); g.fillStyle = "hsl(345 100% 60% / .16)"; g.lineWidth = 1.5 * d;
  g.beginPath(); g.arc(sx(recvPos.x, recvPos.z), sy(recvPos.x, recvPos.y, recvPos.z), recvRadius * zoom, 0, 2 * Math.PI);
  g.fill(); g.stroke();
}

function turn() {
  frame = 0;
  if (!onScreen || !view.turning || document.hidden) return;
  view.azi += 0.003;
  drawPlanet();
  frame = requestAnimationFrame(turn);
}
function resume() { if (!frame && onScreen && view.turning && !document.hidden) frame = requestAnimationFrame(turn); }
new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; resume(); }).observe(globe);
document.addEventListener("visibilitychange", resume);
globe.addEventListener("pointerdown", e => {
  drag = { x: e.clientX, y: e.clientY };
  view.turning = false;
  globe.setPointerCapture(e.pointerId);
});
globe.addEventListener("pointermove", e => {
  if (!drag) return;
  view.azi -= (e.clientX - drag.x) * 0.005;
  view.lat = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, view.lat + (e.clientY - drag.y) * 0.005));
  drag = { x: e.clientX, y: e.clientY };
  drawPlanet();
});
for (const type of ["pointerup", "pointercancel"]) globe.addEventListener(type, () => { drag = null; });

// The page opens already tracing the first planet, so the plot is never empty.
// Nothing sounds until a button is pressed (audio needs a gesture anyway).
(function init() {
  try {
    planet(state.planet);
    draw();
    drawPlanet();
    setStatus(describeIdle());
    $("play").disabled = false;
  } catch (error) {
    setStatus("The demo could not start: " + error.message);
  }
})();

function describeIdle() {
  const p = planets.get(state.planet);
  return p ? `${NAMES[state.planet]}: ${p.taps.length} echoes traced. Press Play.` : "No ray reached the listener.";
}
