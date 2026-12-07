if (window.parent !== window) document.documentElement.classList.add("embedded");

const field = document.querySelector(".field");
const canvas = document.querySelector("#duet");
const paint = canvas.getContext("2d");
const start = document.querySelector("#start");
const target = document.querySelector("#target");
const mute = document.querySelector("#mute");
const channels = [];
let gesture = null;

function updateStart() {
  const ready = channels.length === 2 && channels.every(channel => channel.stage);
  start.disabled = !ready;
  start.textContent = ready ? "Play duet" : "Loading instruments…";
  start.hidden = ready && channels.every(channel => channel.started);
}

function applyLevel(channel) {
  const value = mute.getAttribute("aria-pressed") === "true" ? 0 : channel.level.value / 100;
  channel.frame.contentWindow?.setMixLevel?.(value);
}

for (const [index, letter] of ["A", "B"].entries()) {
  const deck = document.querySelector("#deck").content.firstElementChild.cloneNode(true);
  const name = index === 0 ? "Understory" : "Stomata";
  const level = deck.querySelector("input");
  const reading = deck.querySelector(".reading");
  const frame = document.createElement("iframe");
  frame.allow = "autoplay";
  frame.title = "Instrument engine " + letter;
  frame.inert = true;
  frame.tabIndex = -1;
  deck.querySelector(".pick").textContent = name;
  level.setAttribute("aria-label", name + " level");
  const channel = { letter, frame, level, stage: null, started: false };
  channels.push(channel);
  frame.src = "instruments/cytophone-" + name.toLowerCase() + ".html?v=fixed" + (index ? "&overlay" : "");
  target.options[index + 1].text = name + " only";

  frame.addEventListener("load", () => {
    if (frame.contentWindow.location.href !== frame.src) return;
    const doc = frame.contentDocument;
    channel.stage = doc.querySelector("#stage");
    const tag = doc.querySelector("#weather-tag");
    if (tag) {
      const sync = () => { reading.textContent = tag.textContent; };
      const observer = new MutationObserver(sync);
      observer.observe(tag, { subtree: true, characterData: true, childList: true });
      sync();
      const form = document.querySelector("#location");
      form.querySelector("button").disabled = false;
      form.onsubmit = event => {
        event.preventDefault();
        const city = document.querySelector("#city").value.trim();
        if (city) frame.contentWindow.setWeatherCity(city);
      };
    }
    applyLevel(channel);
    updateStart();
  });
  level.addEventListener("input", () => applyLevel(channel));
  field.prepend(frame);
  document.querySelector(".decks").append(deck);
}

start.addEventListener("click", () => {
  for (const channel of channels) {
    if (channel.started) continue;
    const win = channel.frame.contentWindow;
    win.document.querySelector("#gate").dispatchEvent(new win.PointerEvent("pointerdown"));
    channel.started = true;
  }
  updateStart();
});

function draw() {
  const width = field.clientWidth, height = field.clientHeight;
  const scale = Math.min(2, devicePixelRatio);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  paint.clearRect(0, 0, w, h);
  for (const { stage } of channels) {
    if (stage?.width && stage.height) paint.drawImage(stage, 0, 0, w, h);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

function forward(event) {
  if (gesture && event.pointerId !== gesture.id) return;
  const recipients = gesture?.channels ?? channels.filter(c => target.value === "both" || c.letter === target.value);
  if (event.type === "pointerdown") {
    canvas.setPointerCapture(event.pointerId);
    gesture = { id: event.pointerId, channels: recipients };
  }
  const rect = canvas.getBoundingClientRect();
  for (const channel of recipients) {
    if (!channel.started) continue;
    const win = channel.frame.contentWindow;
    channel.stage.dispatchEvent(new win.PointerEvent(event.type, {
      bubbles: true, cancelable: true, pointerId: event.pointerId, pointerType: event.pointerType,
      clientX: event.clientX - rect.left, clientY: event.clientY - rect.top,
      button: event.button, buttons: event.buttons, pressure: event.pressure, shiftKey: event.shiftKey
    }));
  }
  if (event.type === "pointerup" || event.type === "pointercancel") gesture = null;
}
for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "pointerleave"]) {
  canvas.addEventListener(type, forward);
}
canvas.addEventListener("contextmenu", event => event.preventDefault());
mute.addEventListener("click", () => {
  mute.setAttribute("aria-pressed", String(mute.getAttribute("aria-pressed") !== "true"));
  channels.forEach(applyLevel);
});

