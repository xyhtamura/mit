export const works = {
  fashionHour: { label: "Fashion Hour Omnipresence", href: "https://xyhtamura.github.io/#fashion-hour-omnipresence" },
  fiveWays: { label: "Five Ways Through", href: "https://xyhtamura.github.io/five-ways-through/" },
  weizenbaum: { label: "LLMs and the Patterns", href: "https://denkwerkstatt.berlin/ANNA-STRASSER/ORGANIZED-EVENTS/LLMs-in-Berlin/" },
  eosforos: { label: "Eosforos", href: "https://xyhtamura.github.io/#eosforos" },
  music: { label: "Music by Xyh Tamura", href: "https://xyhtamura.bandcamp.com/" },
  xyhnthesizer: { label: "xyhnthesizer", href: "https://xyhtamura.github.io/#xyhnthesizer" },
  catchment: { label: "Catchment", href: "https://xyhtamura.github.io/catchment/" },
  insulae: { label: "Insulae Incognitae", href: "https://xyhtamura.github.io/insulae-incognitae/" },
  pacingTo: { label: "Pacing To", href: "https://crookedtreerecords.bandcamp.com/album/pacing-to" },
  loveLetter: { label: "love-letter-for-you.txt", href: "https://xyhtamura.github.io/loveletterforyou/" },
  gliese: { label: "Gliese", href: "https://xyhtamura.github.io/gliese/" },
  kosmica: { label: "The Radial Poetics of Planets and Stars", href: "https://xyhtamura.github.io/blog/radial-poetics-planets-stars.html" },
  feelingTogether: { label: "Feeling Together", href: "https://xyhtamura.github.io/#feeling-together" },
  istorya: { label: "Istorya sang Bȧlatyagon", href: "https://xyhtamura.github.io/istorya-sang-balatyagon/" },
  tabota: { label: "TaboTa Roll", href: "https://xyhtamura.github.io/tabota/roll/" },
  gahuema: { label: "Gahuema", href: "https://xyhtamura.github.io/gahuema/" },
  aliquoto: { label: "Aliquoto", href: "https://xyhtamura.github.io/anexacta/aliquoto/" },
  handcam: { label: "Handcam reel", href: new URL("./media/clips/03-handcam-reel.mp4", import.meta.url).href },
  tanimKalye: { label: "Tanim-Kalye", href: "https://xyhtamura.github.io/tanim-kalye/" },
  impossibility: { label: "The Impossibility of Form in the Mind", href: "https://www.youtube.com/watch?v=kkkaUMaLbkI" },
  open4: { label: "Open4 at VIDEOAKTION #7", href: "https://www.attaqueerlevisible.com/videoaktion-7/" },
  drawingTheHours: { label: "Drawing the Hours", href: "https://xyhtamura.github.io/drawing-the-hours/" },
  cornice: { label: "Cornice", href: "https://xyhtamura.github.io/cornice/" },
  magicStaff: { label: "The Magic Staff", href: "https://xyhtamura.github.io/the-magic-staff/" },
  kikik: { label: "kíkik", href: "https://xyhtamura.github.io/kikik/" },
  physicsThesis: { label: "Physics thesis", href: "https://xyhtamura.github.io/gliese/application%20of%20the%20lagrangian%20thesis.pdf" },
  plasticoid: { label: "Plasticoid", href: "https://xyhtamura.github.io/plasticoid/" },
  nightBus: { label: "Night Bus", href: "https://xyhtamura.github.io/of-another-shore/nightbus.html" },
  naughtyMaids: { label: "Naughty Maids", href: "https://xyhtamura.github.io/#naughty-maids" },
  manifest: { label: "Manifest", href: "https://vimeo.com/1019003508" },
  palibut: { label: "Palibut-Libot", href: "https://xyhtamura.github.io/#palibut-libot" },
  spoliarium: { label: "Spoliarium", href: "https://tickets.tribecapac.org/spoliarium-the-opera-premiere-performance" },
  selecta: { label: "Selecta Carte d’Or", href: "https://www.youtube.com/watch?v=Ee93Wmt1GTk" },
  secondLife: { label: "Second Life", href: "https://xyhtamura.github.io/#second-life" },
  foamGreenCity: { label: "Foam Green City", href: "https://xyhtamura.github.io/foam-green-city/" },
  biopsy: { label: "Biopsy (PDF)", href: "https://xyhtamura.github.io/Biopsy.pdf" },
  hauntotechnics: { label: "Hauntotechnics", href: "https://xyhtamura.github.io/#hauntotechnics" },
  fashionPortrait: { label: "Fashion portrait", href: "https://www.instagram.com/p/DOtRiRSAdgQ/" },
  titanopsis: { label: "Titanopsis calcarea bizarre", href: "https://xyhtamura.github.io/#titanopsis" },
  diceCult: { label: "The Dice Cult", href: "https://www.youtube.com/c/TheDiceCult" },
};

// Times are relative to the narration. Camera shots clear the destination.
const cuts = [
  [2.3, "fashionHour", "fiveWays"],
  [3.43, "weizenbaum"],
  [4.35, "eosforos"],
  [5.45, "catchment"],
  [6.6, "insulae"],
  [8, "pacingTo"],
  [9.7, "loveLetter"],
  [11.4, "gliese"],
  [12.2, "kosmica"],
  [13.25, "feelingTogether"],
  [14.55, "istorya"],
  [16.15, "tabota", "gahuema"],
  [17.5, "aliquoto", "handcam"],
  [18.45, "istorya"],
  [20.15, "tanimKalye"],
  [21.45, "open4"],
  [22.95, "drawingTheHours", "cornice"],
  [24.1, "magicStaff"],
  [25.15, null],
  [27.35, "kikik"],
  [30.15, "physicsThesis"],
  [31.45, "plasticoid"],
  [33.8, null],
  [36.1, "nightBus"],
  [37.55, "naughtyMaids"],
  [38.75, "manifest"],
  [41.08, "palibut"],
  [42.33, "spoliarium"],
  [42.9, "selecta"],
  [43.65, "music"],
  [44.85, "secondLife"],
  [46, "foamGreenCity"],
  [47, "biopsy", "hauntotechnics"],
  [47.8, "fashionPortrait", "titanopsis"],
  [48.65, "diceCult"],
  [49.4, "impossibility"],
  [50.5, null],
];

// The singing excerpt shifts Insulae Incognitae and every later shot.
const toFrames = seconds => Math.round(seconds * 30 + 1e-8);
const trimStartFrames = 27; // Matches intro-edit.json.
const sourceEndFrame = 1506;
const excerptStart = toFrames(6.6);
const excerptFrames = toFrames(3);
const endFrame = sourceEndFrame + excerptFrames;
const frames = cuts.flatMap(([seconds, work, companion]) => {
  const frame = toFrames(seconds);
  const resumed = [frame < excerptStart ? frame : frame + excerptFrames, work, companion];
  return frame === excerptStart ? [[frame, "xyhnthesizer"], resumed] : [resumed];
});

const original = frames.slice(0, -1).flatMap(([start, work, companion], index) => work && start < endFrame ? [{
  work,
  companion,
  start: Math.max(0, start - trimStartFrames) / 30,
  end: (Math.min(frames[index + 1][0], endFrame) - trimStartFrames) / 30,
}] : []);

// Keep fields and formats, then move studies and professional work forward.
const opening = original.flatMap(cue => {
  if (cue.start < 27.2) return [{ ...cue, end: Math.min(cue.end, 27.2) }];
  if (cue.end <= 32.3) return [];
  return [{ ...cue, start: Math.max(32.3, cue.start) - 5.1, end: cue.end - 5.1 }];
});

// Only the last two closing links show titles, at the top right.
works.harvest = { label: "Harvests Happen", href: "https://xyhtamura.github.io/harvests-happen/", firstPanelOnly: true };
works.drawingTheDay = { label: "Drawing the Day", href: "https://taperzine.org/17/drawing_the_day.html", badge: "right" };
works.prolepsis = { label: "ProLepsis", href: "https://xyhtamura.github.io/hindcasts/prolepsis/", badge: "right" };
// The finished intro starts this many seconds later, on the first word.
// Matches OPENING_TRIM in scripts/recut_intro.py.
const openingTrim = 3 / 30;
const trimmed = cue => ({ ...cue, start: Math.max(0, cue.start - openingTrim), end: cue.end - openingTrim });

export const cues = [
  ...opening,
  { start: 49.1, end: 51.5, work: "harvest" },
  { start: 1613 / 30, end: 56.6, work: "kikik" },
  { start: 65, end: 66.9, work: "drawingTheDay" },
  { start: 66.9, end: 69.2, work: "prolepsis" },
].map(trimmed);
export const badgeEnd = 47.2 - openingTrim;

const sidePairs = [
  [
    { label: "DriftHam", subtitle: "online radio drifter", image: new URL("./media/stills/driftham.png", import.meta.url).href, portrait: true, href: "https://xyhtamura.github.io/driftham/" },
    { label: "Plica", subtitle: "unfolding hyperzine", image: new URL("./media/stills/plica.png", import.meta.url).href, href: "https://xyhtamura.github.io/plica/" },
  ],
  [
    { label: "Timbre 2026 programme", image: new URL("./media/stills/05-timbre-programme.jpg", import.meta.url).href, href: "https://timbreconference.org/timbre2026/schedule/" },
    { label: "Night Bus talk", image: new URL("./media/stills/05-night-bus-talk.jpg", import.meta.url).href, href: "https://xyhtamura.github.io/#intermedia-musicopoetics" },
  ],
  [
    { label: "Where You Were Last Seen", image: "img/works/where-you-were-last-seen.jpg", href: "https://xyhtamura.github.io/where-you-were-last-seen/" },
    { label: "CUTLINE", image: "img/works/cutline.jpg", href: "https://xyhtamura.github.io/cutline/" },
  ],
];

// Give the on-camera gaps within the montage their own pairs.
export const sideCues = opening.flatMap(({ start }, index) => {
  const previousEnd = opening[index - 1]?.end ?? 0;
  return previousEnd < start ? [{ start: previousEnd, end: start }] : [];
}).map((cue, index) => ({ ...trimmed(cue), works: sidePairs[index % sidePairs.length] }));
