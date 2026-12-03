// ?work=gliese shows the Gliese entry alone, so one work can be sent by link.
// #work-gliese, by contrast, opens the whole page at that entry.
const soloName = new URLSearchParams(location.search).get("work")?.replace(/^work-/, "");
const solo = soloName && document.getElementById("work-" + soloName);
if (solo?.classList.contains("work-entry")) {
  for (const entry of document.querySelectorAll(".work-entry")) {
    if (entry !== solo) entry.remove();
  }
  const lab = solo.dataset.labs.split(" ")[0];
  if (lab) document.querySelector(`.lab-switch [value="${lab}"]`).checked = true;
  const heading = solo.querySelector("h3").cloneNode(true);
  heading.querySelector(".year")?.remove();
  document.title = heading.textContent.trim() + " · Xyh Tamura";
  const allWorks = document.createElement("a");
  allWorks.className = "intro-jump";
  allWorks.href = "./#" + solo.id;
  allWorks.textContent = "See all works";
  document.querySelector(".page-jumps").replaceChildren(allWorks);
  document.documentElement.classList.add("single-work");
}

const labOptions = document.querySelector(".lab-switch");
const labEntries = document.querySelectorAll("#labs article");
const songs = document.querySelector("#tracks");
const audio = document.querySelector(".playlist audio");
const songLink = document.querySelector("#song-link");
const viewer = document.querySelector("#viewer");

const sequence = document.querySelector(".work-sequence");
const labSection = document.querySelector("#labs");
const rail = document.querySelector(".lab-rail");
const single = document.documentElement.classList.contains("single-work");

const navigation = document.querySelector(".work-navigation");
const dots = navigation.querySelector(".work-dots");
const picker = navigation.querySelector("select");
const works = [...document.querySelectorAll(".work-entry")].map(entry => {
  const heading = entry.querySelector("h3").cloneNode(true);
  heading.querySelector(".year")?.remove();
  const name = heading.textContent.trim();
  const link = document.createElement("a");
  link.href = "#" + entry.id;
  const label = document.createElement("span");
  label.textContent = name;
  link.append(label);
  if (entry.closest("#labs")) link.classList.add("lab-dot");
  dots.append(link);
  return { entry, link, name };
});

let visibleWorks = [];
let currentWork;
let frame = 0;

function markCurrentWork() {
  frame = 0;
  const readingLine = innerHeight * 0.32;
  const current = visibleWorks.findLast(({entry}) => entry.getBoundingClientRect().top <= readingLine);
  if (current === currentWork) return;
  currentWork?.link.removeAttribute("aria-current");
  currentWork = current;
  current?.link.setAttribute("aria-current", "location");
  picker.value = current?.entry.id ?? "";
}

// The side tabs appear once the lab tabs at the top of the section have
// scrolled away, and leave again after the last lab entry.
function placeRail() {
  if (single) return;
  const shown = labOptions.getBoundingClientRect().bottom < 0
    && labSection.getBoundingClientRect().bottom > innerHeight * 0.35;
  rail.toggleAttribute("data-shown", shown);
  rail.inert = !shown;
}

function scheduleUpdate() {
  if (!frame) frame = requestAnimationFrame(() => { markCurrentWork(); placeRail(); });
}

function selectLab() {
  const lab = labOptions.querySelector(":checked").value;
  sequence.dataset.lab = lab;
  for (const button of rail.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", button.dataset.lab === lab);
  }
  for (const entry of labEntries) {
    entry.hidden = !entry.dataset.labs.split(" ").includes(lab);
    if (entry.hidden) entry.querySelectorAll("video, audio").forEach(media => media.pause());
  }
  visibleWorks = works.filter(({entry}) => !entry.hidden);
  for (const {entry, link} of works) link.hidden = entry.hidden;
  picker.replaceChildren(new Option("Choose a work", ""),
    ...visibleWorks.map(({entry, name}) => new Option(name, entry.id)));
  picker.options[0].disabled = true;
  picker.value = currentWork?.entry.id ?? "";
  markCurrentWork();
}

function revealLinkedWork() {
  const target = document.getElementById(location.hash.slice(1));
  const entry = target?.closest(".work-entry");
  if (!entry?.hidden) return;
  const lab = entry.dataset.labs.split(" ")[0];
  labOptions.querySelector(`[value="${lab}"]`).checked = true;
  selectLab();
  target.scrollIntoView();
}

function selectSong() {
  const track = songs.selectedOptions[0];
  audio.src = "media/music/" + track.value + ".mp3";
  audio.setAttribute("aria-label", track.textContent);
  document.querySelector("#song-note").textContent = track.dataset.note;
  songLink.hidden = !track.dataset.url;
  if (track.dataset.url) songLink.href = track.dataset.url;
  else songLink.removeAttribute("href");
}

function stepSong(offset) {
  songs.selectedIndex = (songs.selectedIndex + offset + songs.length) % songs.length;
  selectSong();
}

// Without this script, a collage picture opens as its own page.
for (const slot of document.querySelectorAll(".slot")) {
  slot.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const picture = slot.querySelector("img");
    const large = viewer.querySelector("img");
    large.src = slot.href;
    large.alt = picture.alt;
    viewer.querySelector("p").textContent = picture.alt;
    viewer.showModal();
  });
}
viewer.addEventListener("click", () => viewer.close());
labOptions.addEventListener("change", selectLab);
rail.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  labOptions.querySelector(`[value="${button.dataset.lab}"]`).checked = true;
  selectLab();
  labSection.querySelector(".work-entry:not([hidden])")?.scrollIntoView();
});
if (songs) {
  songs.addEventListener("change", selectSong);
  document.querySelector("#prev").addEventListener("click", () => stepSong(-1));
  document.querySelector("#next").addEventListener("click", () => stepSong(1));
}
document.addEventListener("play", event => {
  if (!(event.target instanceof HTMLMediaElement)) return;
  for (const media of document.querySelectorAll("audio, video")) {
    if (media !== event.target) media.pause();
  }
  document.querySelectorAll(".instrument-demo[open]").forEach(demo => demo.open = false);
  document.querySelector("#tabota-demo iframe")?.contentWindow?.postMessage("tabota:pause", location.origin);
}, true);
picker.addEventListener("change", () => {
  location.hash = picker.value;
});
window.addEventListener("hashchange", revealLinkedWork);
window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", scheduleUpdate);
new ResizeObserver(scheduleUpdate).observe(document.querySelector(".work-sequence"));
selectLab();
revealLinkedWork();
navigation.hidden = false;
if (!single) {
  rail.hidden = false;
  placeRail();
}
if (songs) selectSong();
