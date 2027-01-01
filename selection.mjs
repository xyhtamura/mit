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
const viewer = document.querySelector("#viewer");

const sequence = document.querySelector(".work-sequence");
const labSection = document.querySelector("#labs");
const rail = document.querySelector(".lab-rail");
const notice = document.querySelector(".lab-notice");
const tabsBelow = matchMedia("(max-width: 47.999rem), (max-height: 20rem)");
const single = document.documentElement.classList.contains("single-work");

const navigation = document.querySelector(".work-navigation");
const intro = { entry: document.querySelector("#intro"), link: navigation.querySelector(".intro-dot") };
const dots = navigation.querySelector(".work-rail");
const picker = navigation.querySelector("select");
picker.add(new Option(intro.link.textContent, intro.entry.id));

// Build both navigators in page order, with one group per section.
const groups = [...sequence.querySelectorAll(".selection")].map(section => {
  const group = document.createElement("div");
  group.setAttribute("role", "group");
  if (section === labSection) group.className = "lab-dots";
  dots.append(group);
  const options = document.createElement("optgroup");
  picker.append(options);
  const works = [...section.querySelectorAll(".work-entry")].map(entry => {
    const heading = entry.querySelector("h3").cloneNode(true);
    heading.querySelector(".year")?.remove();
    const name = heading.textContent.trim();
    const link = document.createElement("a");
    link.href = "#" + entry.id;
    const label = document.createElement("span");
    label.textContent = name;
    const caption = document.createElement("small");
    caption.setAttribute("aria-hidden", "true"); // The group already names the section.
    label.append(caption);
    link.append(label);
    group.append(link);
    return { entry, link, name, caption };
  });
  return { section, heading: section.querySelector("h2"), group, options, works };
});

let visibleWorks = [];
let currentWork;
let frame = 0;

function markCurrentWork() {
  frame = 0;
  const readingLine = innerHeight * 0.32;
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
  const current = atEnd ? visibleWorks.at(-1)
    : visibleWorks.findLast(({start}) => start.getBoundingClientRect().top <= readingLine) ?? intro;
  if (current === currentWork) return;
  currentWork?.link.removeAttribute("aria-current");
  currentWork = current;
  current?.link.setAttribute("aria-current", "location");
  picker.value = current?.entry.id ?? "";
}

let noticeTimer = 0;
// When the reader last left the lab entries. Coming back after at least
// AWAY_MS shows the notice again, even if the lab has not changed; a
// shorter trip across the edge does not, so it does not keep flashing.
const AWAY_MS = 8000;
let leftLabsAt = -Infinity;

// "You are viewing works for: <lab>", for a few seconds.
function announceLab() {
  const selected = labOptions.querySelector(":checked");
  const name = document.createElement("strong");
  name.textContent = selected.labels[0].textContent.trim();
  notice.dataset.lab = selected.value;
  notice.replaceChildren("You are viewing works for:", name,
    `Use the tabs ${tabsBelow.matches ? "below" : "on the left"} to switch.`);
  clearTimeout(noticeTimer);
  notice.hidden = false;
  notice.offsetWidth; // Lay it out hidden first, so the fade-in runs.
  notice.toggleAttribute("data-shown", true);
  noticeTimer = setTimeout(dismissNotice, 4200);
}

function dismissNotice() {
  clearTimeout(noticeTimer);
  notice.removeAttribute("data-shown");
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 400);
}

// The side tabs appear once the lab tabs at the top of the section have
// scrolled away, and leave again after the last lab entry. Arriving there
// shows the notice; leaving takes it down early.
function placeRail() {
  if (single) return;
  const shown = labOptions.getBoundingClientRect().bottom < 0
    && labSection.getBoundingClientRect().bottom > innerHeight * 0.35;
  const wasShown = rail.hasAttribute("data-shown");
  if (shown && !wasShown && performance.now() - leftLabsAt >= AWAY_MS) announceLab();
  if (!shown && wasShown) {
    leftLabsAt = performance.now();
    if (notice.hasAttribute("data-shown")) dismissNotice();
  }
  rail.toggleAttribute("data-shown", shown);
  rail.inert = !shown;
}

function scheduleUpdate() {
  if (!frame) frame = requestAnimationFrame(() => { markCurrentWork(); placeRail(); });
}

function selectLab() {
  const selected = labOptions.querySelector(":checked");
  const lab = selected.value;
  sequence.dataset.lab = lab;
  for (const button of rail.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", button.dataset.lab === lab);
  }
  for (const entry of labEntries) {
    entry.hidden = !entry.dataset.labs.split(" ").includes(lab);
    if (entry.hidden) entry.querySelectorAll("video, audio").forEach(media => media.pause());
  }
  visibleWorks = [];
  for (const { section, heading, group, options, works } of groups) {
    const title = section === labSection ? selected.labels[0].textContent.trim()
      : heading.textContent.trim();
    group.setAttribute("aria-label", title);
    options.label = title;
    options.replaceChildren();
    for (const work of works) {
      const { entry, link, name, caption } = work;
      link.hidden = entry.hidden;
      if (entry.hidden) continue;
      caption.textContent = title;
      // A jump to a section heading should mark its first visible work.
      work.start = options.children.length ? entry : heading;
      visibleWorks.push(work);
      options.append(new Option(name, entry.id));
    }
  }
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
  announceLab();
});
document.addEventListener("play", event => {
  if (!(event.target instanceof HTMLMediaElement)) return;
  // A song's silent picture plays along with its audio; see songs.mjs.
  if (event.target.hasAttribute("data-follows-audio")) return;
  for (const media of document.querySelectorAll("audio, video")) {
    if (media !== event.target) media.pause();
  }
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
