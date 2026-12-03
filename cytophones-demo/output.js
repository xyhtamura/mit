const duetOverlay = new URLSearchParams(location.search).has('overlay');
let output;
let level = 0.5;
function mixOutput(context) {
  output = context.createGain();
  output.gain.value = level;
  output.connect(context.destination);
  return output;
}
function setMixLevel(value) {
  level = value;
  if (output) output.gain.setTargetAtTime(level, output.context.currentTime, 0.015);
}
document.addEventListener("DOMContentLoaded", () => {
  const gate = document.querySelector("#gate");
  gate.tabIndex = 0;
  gate.setAttribute("role", "button");
  gate.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    gate.dispatchEvent(new PointerEvent("pointerdown"));
  });
  gate.addEventListener("pointerdown", () => { gate.tabIndex = -1; }, {once: true});
});

