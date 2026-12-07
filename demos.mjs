// Demo boxes. Each demo waits in a box the size of the running demo, so the page
// does not move when one loads. A box marked data-autoload starts with the page
// (its iframe is lazy, so it still waits until it nears the screen); every other
// box loads only when its button is pressed. × unloads the iframe and frees its
// CPU and memory; Full screen takes the whole box, bar included, so × stays in reach.
//
// Which demos autoload was measured with scripts/measure_demos.cjs: the ones that
// use no CPU until touched and start no worker on load.
//
// Only one demo makes sound at a time. When a demo loads or a video plays, every
// other demo that is running gives way: one with data-pause-message is sent that
// message (the TaboTa Roll pauses itself), and any other is unloaded back into its
// box. An autoloaded demo nobody has touched is left alone, since it is silent.

const boxes = [...document.querySelectorAll(".demo-box")];
const frameIn = box => box.querySelector(".demo-stage iframe");
const canFullscreen = document.fullscreenEnabled && Element.prototype.requestFullscreen;

function giveWay(except) {
  for (const box of boxes) {
    const frame = frameIn(box);
    if (box === except || !frame) continue;
    if (box.dataset.pauseMessage) frame.contentWindow?.postMessage(box.dataset.pauseMessage, location.origin);
    else if (box.dataset.used || !box.hasAttribute("data-autoload")) unload(box);
  }
}

function watchUse(box, frame) {
  const mark = () => { box.dataset.used = "true"; };
  frame.addEventListener("load", () => {
    try {
      for (const type of ["pointerdown", "keydown"]) frame.contentWindow.addEventListener(type, mark, true);
    } catch { mark(); } // A cross-origin demo cannot be watched; treat it as in use.
  });
}

function load(box, { quiet = false } = {}) {
  if (frameIn(box)) return;
  const stage = box.querySelector(".demo-stage");
  if (!quiet) {
    giveWay(box);
    document.querySelectorAll("audio, video").forEach(media => media.pause());
  }
  stage.append(box.querySelector("template").content.cloneNode(true));
  watchUse(box, frameIn(box));
  stage.querySelector(".demo-load").hidden = true;
  box.querySelector(".demo-controls").hidden = false;
  box.dataset.state = "loaded";
  if (!quiet) {
    box.dataset.used = "true";
    frameIn(box).focus();
  }
}

function unload(box) {
  const frame = frameIn(box);
  if (!frame) return;
  const hadFocus = box.contains(document.activeElement);
  setFull(box, false);
  frame.remove();
  box.querySelector(".demo-controls").hidden = true;
  const button = box.querySelector(".demo-load");
  button.hidden = false;
  delete box.dataset.state;
  delete box.dataset.used;
  if (hadFocus) button.focus();
}

function isFull(box) {
  return document.fullscreenElement === box || box.classList.contains("is-full");
}

// Element full screen where the browser allows it; elsewhere (iPhone Safari, or
// an embedding page that refuses) the box is fixed over the page instead.
function setFull(box, on) {
  if (on === isFull(box)) return;
  if (!on) {
    if (document.fullscreenElement === box) document.exitFullscreen();
    box.classList.remove("is-full");
    document.documentElement.classList.remove("demo-covering");
  } else if (canFullscreen) {
    box.requestFullscreen().catch(() => cover(box));
  } else {
    cover(box);
  }
  label(box);
}

function cover(box) {
  box.classList.add("is-full");
  document.documentElement.classList.add("demo-covering");
  label(box);
}

function label(box) {
  const full = isFull(box);
  const button = box.querySelector(".demo-full");
  button.textContent = full ? "Exit full screen" : "Full screen";
  button.setAttribute("aria-pressed", full);
}

for (const box of boxes) {
  box.querySelector(".demo-load").addEventListener("click", () => load(box));
  box.querySelector(".demo-close").addEventListener("click", () => unload(box));
  box.querySelector(".demo-full").addEventListener("click", () => setFull(box, !isFull(box)));
  box.querySelector(".demo-bar a").addEventListener("click", () => unload(box));
  if (box.hasAttribute("data-autoload")) load(box, { quiet: true });
}

document.addEventListener("fullscreenchange", () => boxes.forEach(label));
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const covering = boxes.find(box => box.classList.contains("is-full"));
  if (covering) setFull(covering, false);
});

// Any video or audio on the page starting makes the demos give way.
document.addEventListener("play", event => {
  if (event.target instanceof HTMLMediaElement) giveWay();
}, true);

// The TaboTa Roll reports when it starts playing.
window.addEventListener("message", event => {
  if (event.origin !== location.origin || event.data !== "tabota:playing") return;
  const source = boxes.find(box => frameIn(box)?.contentWindow === event.source);
  if (!source) return;
  source.dataset.used = "true";
  document.querySelectorAll("audio, video").forEach(media => media.pause());
  giveWay(source);
});
