'use strict';
// Pixel Lesions for the portfolio: the full tool's engine (vendor/engine.js, a
// stamped copy) and its render path, with one photograph already loaded and only
// Growth and Effect exposed. Strain is brightness, drift is zero, and tolerance
// is the full tool's default of 500. Cartridges that need a donor image are left
// out, since there is no way to load one here.

const DEFAULT_GROWTH = 'Lichen';
const DEFAULT_EFFECT = 'Gradient Sort';
const TOLERANCE = 500;
const BATCH = 50;
const SPECIMEN = 'specimen.jpg?v=2';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const baseCanvas = document.createElement('canvas');
const baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
const stage = canvas.parentElement;
const growthSelect = document.getElementById('growth');
const effectSelect = document.getElementById('effect');
const resetButton = document.getElementById('reset');
const statusText = document.getElementById('status');

const growths = availableGrowths.filter(g => !g.requiresDonor);
const effects = availableEffects.filter(e => !e.requiresDonor);

let original = null;
let working = null;
let processing = false;
let frame = 0;
let lesion = [];
let step = 0;
let growth = null;
let effect = null;

const HINT = 'Click the image to grow a lesion. Click again to stop it.';

function setStatus(text, active = false) {
  statusText.textContent = text;
  statusText.classList.toggle('active', active);
}

// ── WebGL overlay: lesion pixels drawn as GL_POINTS, as in the full tool ────────
const glCanvas = document.getElementById('glOverlay');
let gl = null, glProgram = null, glBuffer = null, glPos, glColor, glRes;

function initWebGL(width, height) {
  glCanvas.width = width;
  glCanvas.height = height;
  gl = glCanvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) return;
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = shader(gl.VERTEX_SHADER, `attribute vec2 a_pos; attribute vec3 a_col; uniform vec2 u_res; varying vec3 v_col;
    void main() { vec2 clip = (a_pos / u_res) * 2.0 - 1.0; gl_Position = vec4(clip * vec2(1.0, -1.0), 0.0, 1.0); gl_PointSize = 1.0; v_col = a_col; }`);
  const fs = shader(gl.FRAGMENT_SHADER, `precision mediump float; varying vec3 v_col; void main() { gl_FragColor = vec4(v_col / 255.0, 1.0); }`);
  if (!vs || !fs) { gl = null; return; }
  glProgram = gl.createProgram();
  gl.attachShader(glProgram, vs);
  gl.attachShader(glProgram, fs);
  gl.linkProgram(glProgram);
  if (!gl.getProgramParameter(glProgram, gl.LINK_STATUS)) { gl = null; return; }
  gl.useProgram(glProgram);
  glPos = gl.getAttribLocation(glProgram, 'a_pos');
  glColor = gl.getAttribLocation(glProgram, 'a_col');
  glRes = gl.getUniformLocation(glProgram, 'u_res');
  glBuffer = gl.createBuffer();
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
}

function drawLesion(coords, pixels) {
  if (!coords.length) return;
  if (gl) {
    const verts = new Float32Array(coords.length * 5);
    for (let i = 0; i < coords.length; i++) {
      const b = i * 5;
      verts[b] = coords[i].x; verts[b + 1] = coords[i].y;
      verts[b + 2] = pixels[i].r; verts[b + 3] = pixels[i].g; verts[b + 4] = pixels[i].b;
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(glRes, glCanvas.width, glCanvas.height);
    gl.bindBuffer(gl.ARRAY_BUFFER, glBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(glPos);
    gl.vertexAttribPointer(glPos, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(glColor);
    gl.vertexAttribPointer(glColor, 3, gl.FLOAT, false, 20, 8);
    gl.drawArrays(gl.POINTS, 0, coords.length);
    ctx.drawImage(baseCanvas, 0, 0);
    ctx.drawImage(glCanvas, 0, 0);
    return;
  }
  // Without WebGL: patch only the lesion's bounding box.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of coords) {
    if (c.x < minX) minX = c.x; if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y; if (c.y > maxY) maxY = c.y;
  }
  const w = maxX - minX + 1;
  const patch = baseCtx.getImageData(minX, minY, w, maxY - minY + 1);
  for (let i = 0; i < coords.length; i++) {
    const idx = ((coords[i].y - minY) * w + (coords[i].x - minX)) * 4;
    patch.data[idx] = pixels[i].r; patch.data[idx + 1] = pixels[i].g; patch.data[idx + 2] = pixels[i].b; patch.data[idx + 3] = 255;
  }
  ctx.drawImage(baseCanvas, 0, 0);
  ctx.putImageData(patch, minX, minY);
}

// ── Lesions ─────────────────────────────────────────────────────────────────────
function start(event) {
  growth = growths.find(g => g.name === growthSelect.value);
  effect = effects.find(e => e.name === effectSelect.value);
  effect.onLesionStart?.();
  const rect = canvas.getBoundingClientRect();
  const x = Math.max(0, Math.min(canvas.width - 1, Math.floor((event.clientX - rect.left) * canvas.width / rect.width)));
  const y = Math.max(0, Math.min(canvas.height - 1, Math.floor((event.clientY - rect.top) * canvas.height / rect.height)));
  growth.init(x, y, working, getPixelColor(x, y, working), TOLERANCE, null);
  lesion = [];
  step = 0;
  processing = true;
  resetButton.disabled = false;
  setStatus(`Growing: ${growth.name}, ${effect.name}. Click to stop.`, true);
  animate();
}

function animate() {
  step++;
  const grown = growth.step(BATCH, { xBias: 0, yBias: 0 });
  for (const c of grown.newCoords) lesion.push({ x: c.x, y: c.y, age: step });
  const result = effect.apply(lesion, working, { sortCriteria: 'brightness', isReversed: false, donorImageData: null });
  if (result && !Array.isArray(result) && result.coords) drawLesion(result.coords, result.colors);
  else drawLesion(lesion, result);
  if (grown.isDone) stop();
  else frame = requestAnimationFrame(animate);
}

function stop() {
  if (!processing) return;
  cancelAnimationFrame(frame);
  processing = false;
  working = ctx.getImageData(0, 0, canvas.width, canvas.height);
  baseCtx.putImageData(working, 0, 0);
  gl?.clear(gl.COLOR_BUFFER_BIT);
  setStatus(HINT);
}

function reset() {
  stop();
  working = new ImageData(new Uint8ClampedArray(original.data), original.width, original.height);
  ctx.putImageData(working, 0, 0);
  baseCtx.putImageData(working, 0, 0);
  resetButton.disabled = true;
  setStatus(HINT);
}

// The canvas keeps its own pixel size; CSS size is set so clicks map exactly.
function fit() {
  if (!canvas.width) return;
  const pad = 24;
  const scale = Math.min((stage.clientWidth - pad) / canvas.width, (stage.clientHeight - pad) / canvas.height);
  canvas.style.width = Math.max(1, Math.floor(canvas.width * scale)) + 'px';
  canvas.style.height = Math.max(1, Math.floor(canvas.height * scale)) + 'px';
}

// ── Boot ────────────────────────────────────────────────────────────────────────
for (const [select, list, chosen] of [[growthSelect, growths, DEFAULT_GROWTH], [effectSelect, effects, DEFAULT_EFFECT]]) {
  for (const item of list) select.add(new Option(item.name, item.name, false, item.name === chosen));
}
canvas.addEventListener('click', event => { if (working) processing ? stop() : start(event); });
resetButton.addEventListener('click', reset);
new ResizeObserver(fit).observe(stage);

const image = new Image();
image.onload = () => {
  canvas.width = baseCanvas.width = image.naturalWidth;
  canvas.height = baseCanvas.height = image.naturalHeight;
  ctx.drawImage(image, 0, 0);
  baseCtx.drawImage(image, 0, 0);
  original = ctx.getImageData(0, 0, canvas.width, canvas.height);
  working = ctx.getImageData(0, 0, canvas.width, canvas.height);
  initWebGL(canvas.width, canvas.height);
  fit();
  setStatus(HINT);
};
image.onerror = () => setStatus('The image could not be loaded.');
image.src = SPECIMEN;

window.__pixelLesionsDemo = { getState: () => ({ processing, lesion: lesion.length, width: canvas.width, growth: growthSelect.value, effect: effectSelect.value }) };
