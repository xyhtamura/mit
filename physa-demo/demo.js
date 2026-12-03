"use strict";
// A reduced Physa: one recorded voice through the instrument's own voice path.
// The worklet in vendor/ is a stamped copy of Physa's, so the sound is Physa's.

const SAMPLE = "../media/samples/returntooffice-vocal.mp3";
const LUTN = 1024;
const TRAIL_BAND = 3; // eight bands over 110-7000 Hz put band 3 at about 650 Hz

// M(q) in ohms over charge q in -1..1, as in Physa's presets.
const CURVES = {
  flat: () => 1200,
  drift: q => 100 * ((q + 1) / 2) + 8000 * (1 - (q + 1) / 2),
  periodic: q => 1200 + 1000 * Math.sin(9 * Math.PI * q),
  switch: q => (q < 0 ? 7000 : 400),
  well: q => 8000 - 7700 * Math.exp(-30 * q * q),
};

// Level trims for this demo only, in dB, so every curve plays near the dry
// voice. Physa's voice makeup assumes the charge sweeps the whole curve; a voice
// keeps it near q = 0, so a curve whose minimum sits there comes out loud.
// Measured 2026-12-03 by rendering the whole phrase offline at drive 1.5.
// The narrow well depends on drive: more drive pushes the charge out of the
// well, so its trim is a table of [drive, dB], read on log drive. The worklet
// limits after the trim, so the table was found by iterating render, measure,
// correct until every point sat within 0.5 dB of the dry voice.
const TRIM_DB = {
  flat: 0, drift: 0, periodic: -0.7, switch: 0.3,
  well: [[0.25, -21.4], [0.5, -19.1], [1, -16.7], [1.5, -15.2], [2, -14.1], [3, -12.6],
    [4, -11.4], [6, -9.9], [8, -8.9], [11, -8], [16, -6.5]],
};

function trimDb(curve, drive) {
  const t = TRIM_DB[curve];
  if (!Array.isArray(t)) return t;
  if (drive <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    const [d1, v1] = t[i];
    if (drive <= d1) {
      const [d0, v0] = t[i - 1];
      const f = Math.log(drive / d0) / Math.log(d1 / d0);
      return v0 + f * (v1 - v0);
    }
  }
  return t[t.length - 1][1];
}

const $ = id => document.getElementById(id);
const canvas = $("trail");
let ctx = null, node = null, out = null, source = null, buffer = null;
let trailV = null, trailI = null, trailW = 0, playing = false;

function lut(name) {
  const f = CURVES[name], table = new Float32Array(LUTN);
  for (let i = 0; i < LUTN; i++) table[i] = Math.max(20, f(-1 + 2 * i / (LUTN - 1)));
  return table;
}

// Drive is divided back out of the level, so it changes the sound, not the volume.
function settings() {
  const drive = +$("gain").value;
  const trim = Math.pow(10, trimDb($("curve").value, drive) / 20);
  return {
    vOn: 1, vGain: drive, vMix: +$("mix").value, vOut: trim / drive,
    NB: 8, vTilt: 1, tband: TRAIL_BAND,
    mu: 1e6, tau: Math.pow(10, 0.3), capF: 0, auto: 0, amp: 0,
  };
}

function labels() {
  $("gainOut").textContent = (+$("gain").value).toFixed(2) + "×";
  const x = +$("mix").value;
  $("mixOut").textContent = x === 0 ? "dry" : x === 1 ? "wet" : Math.round(x * 100) + "% wet";
}

async function setup() {
  ctx = new AudioContext();
  await ctx.audioWorklet.addModule("vendor/physa-worklet.js?v=2");
  node = new AudioWorkletNode(ctx, "physa", {
    numberOfInputs: 1, outputChannelCount: [1],
    processorOptions: { lut: lut($("curve").value), ...settings() },
  });
  node.port.onmessage = e => {
    if (e.data.tv) { trailV = e.data.tv; trailI = e.data.ti; trailW = e.data.tw; }
  };
  out = ctx.createGain();
  out.gain.value = 0.8;
  node.connect(out).connect(ctx.destination);
  const response = await fetch(SAMPLE);
  buffer = await ctx.decodeAudioData(await response.arrayBuffer());
}

async function play() {
  $("status").textContent = "Loading the voice and the circuit.";
  try {
    if (!ctx) await setup();
    await ctx.resume();
  } catch (error) {
    $("status").textContent = "Audio could not start: " + error.message;
    return;
  }
  source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(node);
  source.start();
  playing = true;
  $("play").textContent = "Stop";
  $("play").setAttribute("aria-pressed", "true");
  $("status").textContent = "Playing. The phrase repeats until you stop it.";
  requestAnimationFrame(draw);
}

function stop() {
  if (source) { source.stop(); source.disconnect(); source = null; }
  playing = false;
  ctx?.suspend();
  $("play").textContent = "Play the voice";
  $("play").setAttribute("aria-pressed", "false");
  $("status").textContent = "Stopped.";
}

document.addEventListener("visibilitychange", () => { if (document.hidden && playing) stop(); });

function fit() {
  const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { g: canvas.getContext("2d"), w, h, d };
}

function draw() {
  const { g, w, h, d } = fit();
  const css = getComputedStyle(document.documentElement);
  g.fillStyle = css.getPropertyValue("--plate").trim();
  g.fillRect(0, 0, w, h);
  g.strokeStyle = css.getPropertyValue("--edge").trim();
  g.lineWidth = d;
  g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  if (trailV) {
    let peak = 1e-6;
    for (let i = 0; i < trailV.length; i++) peak = Math.max(peak, Math.abs(trailV[i]), Math.abs(trailI[i]));
    const s = 0.44 * Math.min(w, h) / peak, n = trailV.length;
    g.lineWidth = 1.6 * d;
    for (let k = 1; k < n; k++) {
      const a = (trailW + k - 1) % n, b = (trailW + k) % n;
      g.strokeStyle = `hsl(${165 + 120 * k / n} 55% ${30 + 40 * k / n}% / ${0.15 + 0.85 * k / n})`;
      g.beginPath();
      g.moveTo(w / 2 + trailV[a] * s, h / 2 - trailI[a] * s);
      g.lineTo(w / 2 + trailV[b] * s, h / 2 - trailI[b] * s);
      g.stroke();
    }
  }
  if (playing) requestAnimationFrame(draw);
}

$("play").addEventListener("click", () => (playing ? stop() : play()));
$("curve").addEventListener("change", () => node?.port.postMessage({ lut: lut($("curve").value), ...settings() }));
for (const id of ["gain", "mix"]) {
  $(id).addEventListener("input", () => { labels(); node?.port.postMessage(settings()); });
}
labels();
draw();
