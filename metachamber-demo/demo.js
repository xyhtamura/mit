"use strict";
// A reduced Metachamber: one recorded voice, three choices, and the real engine
// (a stamped copy in vendor/) rendering in a worker.

const SAMPLE = "../media/samples/returntooffice-vocal.mp3";
const $ = id => document.getElementById(id);
const canvas = $("map");

const state = { temporal: "symmetric", stance: "fit", monitor: "wet" };
let ctx = null, worker = null, job = 0, sourceSent = false, mono = null, rate = 0;
let wetBuffer = null, dryBuffer = null, head = 0, gaps = [];
let wetPeaks = null, dryPeaks = null;
let node = null, playing = false, startedAt = 0, offset = 0, renderTimer = 0;

function params() {
  return { stance: state.stance, temporal: state.temporal, temporalBalance: 0.5,
    rtMax: +$("rt").value, rtMin: 0.35, mix: 0.5, spill: -36, maskingCredit: 0.35,
    preDelay: 0.018, damping: 0.55 };
}

function setStatus(text) { $("status").textContent = text; }

async function load() {
  try {
    ctx = new AudioContext();
    const response = await fetch(SAMPLE);
    const decoded = await ctx.decodeAudioData(await response.arrayBuffer());
    mono = decoded.getChannelData(0).slice();
    rate = decoded.sampleRate;
    await ctx.suspend();
    worker = new Worker("worker.js?v=3");
    worker.onmessage = received;
    worker.onerror = e => setStatus("The engine could not start: " + e.message);
    render();
  } catch (error) {
    setStatus("The voice could not be loaded: " + error.message);
  }
}

function render() {
  if (!worker) return;
  const id = ++job;
  setStatus("Measuring the silences and building the rooms.");
  $("play").disabled = true;
  const message = { id, params: params() };
  if (!sourceSent) { message.mono = mono.slice(); message.rate = rate; sourceSent = true; }
  worker.postMessage(message);
}

function peaks(data, n = 1400) {
  const out = new Float32Array(n), step = data.length / n;
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let k = Math.floor(i * step), end = Math.floor((i + 1) * step); k < end; k++) m = Math.max(m, Math.abs(data[k]));
    out[i] = m;
  }
  return out;
}

function received(e) {
  const m = e.data;
  if (m.id !== job) return;
  if (!m.ok) { setStatus("Render failed: " + m.error); return; }
  const sourceTime = currentTime() - head / rate;
  const wasPlaying = playing;
  stopNode();
  // The engine reserves room for the longest possible lead-in and tail. Cut what
  // stays silent, the same amount from both versions so they stay aligned.
  const full = m.channels[0], fullHead = m.meta.sourceOffsetSamples;
  const quiet = 10 ** (-66 / 20), pad = Math.round(0.12 * rate);
  let first = fullHead, last = fullHead + mono.length - 1;
  for (let i = 0; i < fullHead; i++) if (Math.abs(full[i]) > quiet) { first = i; break; }
  for (let i = full.length - 1; i > last; i--) if (Math.abs(full[i]) > quiet) { last = i; break; }
  const start = Math.max(0, first - pad), end = Math.min(full.length, last + 1 + pad);
  const wet = full.subarray(start, end), length = wet.length;
  head = fullHead - start;
  const dry = new Float32Array(length);
  dry.set(mono.subarray(0, Math.min(mono.length, length - head)), head);
  wetBuffer = ctx.createBuffer(1, length, rate); wetBuffer.copyToChannel(wet, 0);
  dryBuffer = ctx.createBuffer(1, length, rate); dryBuffer.copyToChannel(dry, 0);
  // Only silences long enough to see; most sung events run straight into the next.
  gaps = state.stance === "fit" ? m.gaps.filter(([a, b]) => b - a > 0.04 * rate) : [];
  wetPeaks = peaks(wet);
  dryPeaks = peaks(dry);
  // Keep the place in the phrase across a re-render; a stopped player starts over.
  offset = wasPlaying || offset > 0 ? Math.max(0, sourceTime + head / rate) : 0;
  if (offset >= length / rate) offset = 0;
  $("play").disabled = false;
  const fitted = state.stance === "fit"
    ? `${m.gaps.length + 1} sung events, each with a room fitted to the space after it`
    : "one room for every event";
  setStatus(`Rendered: ${fitted}.`);
  if (wasPlaying) play(); else draw();
}

function currentBuffer() { return state.monitor === "dry" ? dryBuffer : wetBuffer; }
function currentTime() {
  if (!wetBuffer) return 0;
  return playing ? offset + (ctx.currentTime - startedAt) : offset;
}

function stopNode() {
  if (node) { node.onended = null; try { node.stop(); } catch {} node.disconnect(); node = null; }
  if (playing) offset = currentTime();
  playing = false;
}

async function play() {
  const buffer = currentBuffer();
  if (!buffer) return;
  await ctx.resume();
  if (offset >= buffer.duration - 0.01) offset = 0;
  node = ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(ctx.destination);
  node.onended = () => { playing = false; offset = 0; node = null; button(); draw(); };
  node.start(0, offset);
  startedAt = ctx.currentTime;
  playing = true;
  button();
  requestAnimationFrame(tick);
}

function pause() { stopNode(); ctx?.suspend(); button(); draw(); }
function button() {
  $("play").textContent = playing ? "Pause" : "Play";
  $("play").setAttribute("aria-pressed", String(playing));
}
function tick() { draw(); if (playing) requestAnimationFrame(tick); }

function fit() {
  const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { g: canvas.getContext("2d"), w, h };
}

function draw() {
  const { g, w, h } = fit();
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  g.fillStyle = css("--deep");
  g.fillRect(0, 0, w, h);
  if (!wetBuffer) return;
  const total = wetBuffer.length, x = s => (s / total) * w, mid = h / 2;
  g.fillStyle = css("--gap");
  for (const [a, b] of gaps) g.fillRect(x(a + head), 0, Math.max(1, x(b) - x(a)), h);
  const band = (data, color) => {
    g.fillStyle = color;
    const n = data.length, bw = w / n;
    for (let i = 0; i < n; i++) {
      const y = Math.min(1, data[i] * 1.1) * mid * 0.92;
      g.fillRect(i * bw, mid - y, Math.max(1, bw), 2 * y);
    }
  };
  band(wetPeaks, css("--halo"));
  band(dryPeaks, css("--lamp"));
  const t = currentTime() * rate;
  g.fillStyle = css("--cyan");
  g.fillRect(x(t), 0, Math.max(2, w / 600), h);
}

function choose(group, key, value) {
  for (const b of document.querySelectorAll(`[data-${group}]`)) b.setAttribute("aria-pressed", String(b.dataset[group] === value));
  state[key] = value;
  render();
}

$("play").addEventListener("click", () => (playing ? pause() : play()));
for (const b of document.querySelectorAll("[data-temporal]")) b.addEventListener("click", () => choose("temporal", "temporal", b.dataset.temporal));
for (const b of document.querySelectorAll("[data-stance]")) b.addEventListener("click", () => choose("stance", "stance", b.dataset.stance));
for (const mode of ["wet", "dry"]) {
  $(mode).addEventListener("click", () => {
    const was = playing;
    stopNode();
    state.monitor = mode;
    $("wet").setAttribute("aria-pressed", String(mode === "wet"));
    $("dry").setAttribute("aria-pressed", String(mode === "dry"));
    if (was) play(); else draw();
  });
}
$("rt").addEventListener("input", () => {
  $("rtOut").textContent = (+$("rt").value).toFixed(1) + " s";
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 250);
});
canvas.addEventListener("click", e => {
  if (!wetBuffer) return;
  const r = canvas.getBoundingClientRect();
  const was = playing;
  stopNode();
  offset = ((e.clientX - r.left) / r.width) * wetBuffer.duration;
  if (was) play(); else draw();
});
document.addEventListener("visibilitychange", () => { if (document.hidden && playing) pause(); });
window.addEventListener("resize", draw);
load();
