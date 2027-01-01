// The singing entry's player. The track list is plain links to the MP3s, so
// without this script each song still opens on its own. scripts/make_songs.py
// writes the list and media/music/peaks.json, which holds each waveform.
const player = document.querySelector(".playlist");
const tracks = [...document.querySelectorAll(".track-list .track")];

if (player && tracks.length) {
  const audio = player.querySelector("audio");
  const art = player.querySelector(".deck-art");
  const title = player.querySelector("#song-title");
  const album = player.querySelector("#song-album");
  const note = player.querySelector("#song-note");
  const link = player.querySelector("#song-link");
  const play = player.querySelector("#play");
  const seek = player.querySelector("#seek");
  const now = player.querySelector("#song-now");
  const length = player.querySelector("#song-length");
  const wave = player.querySelector(".wave");
  const paths = wave.querySelectorAll("path");
  let peaks = {};
  let current = 0;

  // A track with data-video shows its music video in place of the cover. The
  // MP3 makes all the sound; this picture is silent and follows its clock, so
  // the song runs on under the cover when the video is the shorter of the two.
  const picture = document.createElement("video");
  picture.muted = true;
  picture.playsInline = true;
  picture.preload = "none";
  picture.disablePictureInPicture = true;
  picture.setAttribute("data-follows-audio", "");
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let pictureAllowed = true;

  const past = () => picture.duration && audio.currentTime >= picture.duration - 0.05;

  function followAudio() {
    const source = pictureAllowed && tracks[current].dataset.video;
    if (!source) return;
    if (past()) {
      picture.classList.remove("is-showing");
      picture.pause();
      return;
    }
    if (audio.paused) {
      picture.pause();
      if (picture.readyState && !picture.seeking) picture.currentTime = audio.currentTime;
      return;
    }
    if (!picture.getAttribute("src")) picture.src = source;
    if (picture.paused) picture.play().catch(() => {});
    if (!picture.readyState || picture.seeking) return;
    // Seek across large gaps. For smaller ones, aim to close the gap in
    // half a second, limiting the speed change to 15% on the silent video.
    const behind = audio.currentTime - picture.currentTime;
    if (Math.abs(behind) > 0.3) {
      picture.playbackRate = 1;
      picture.currentTime = audio.currentTime;
    } else {
      const correction = Math.max(-0.15, Math.min(0.15, behind * 2));
      picture.playbackRate = Math.abs(behind) < 0.02 ? 1 : 1 + correction;
    }
  }

  function clearPicture() {
    picture.classList.remove("is-showing");
    picture.pause();
    if (picture.getAttribute("src")) {
      picture.removeAttribute("src");
      picture.load();
    }
  }

  const showPicture = () => {
    if (picture.getAttribute("src") && !past()) picture.classList.add("is-showing");
  };
  picture.addEventListener("playing", () => { followAudio(); showPicture(); });
  picture.addEventListener("seeked", showPicture);
  // Browsers may pause a silent video in a background tab.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) followAudio(); });

  const clock = seconds => {
    const s = Math.max(0, Math.round(seconds || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const duration = () => audio.duration || Number(tracks[current].dataset.duration);

  // One closed shape above a midline and a shallower reflection below it,
  // traced through the midpoints between samples so the outline stays curved.
  function shape(points) {
    if (!points?.length) return "";
    const step = 1000 / (points.length - 1);
    const contour = (base, scale) => {
      const ys = points.map(v => base + v * scale);
      let d = `M0 ${base} L0 ${ys[0].toFixed(1)}`;
      for (let i = 1; i < ys.length; i++) {
        const x0 = (i - 1) * step, x1 = i * step;
        d += ` Q${x0.toFixed(1)} ${ys[i - 1].toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((ys[i - 1] + ys[i]) / 2).toFixed(1)}`;
      }
      return d + ` L1000 ${ys.at(-1).toFixed(1)} L1000 ${base}Z`;
    };
    return contour(64, -0.62) + " " + contour(67, 0.31);
  }

  function showProgress() {
    const total = duration();
    const fraction = total ? Math.min(1, audio.currentTime / total) : 0;
    wave.style.setProperty("--p", fraction);
    if (document.activeElement !== seek) seek.value = Math.round(fraction * 1000);
    now.textContent = clock(audio.currentTime);
    seek.setAttribute("aria-valuetext", `${clock(audio.currentTime)} of ${clock(total)}`);
  }

  function choose(index, start, byHand = false) {
    current = (index + tracks.length) % tracks.length;
    const track = tracks[current];
    tracks.forEach(t => {
      t.removeAttribute("aria-current");
      t.classList.remove("is-playing");
    });
    track.setAttribute("aria-current", "true");
    art.replaceChildren(track.querySelector(".track-art").firstElementChild.cloneNode(true));
    const image = art.querySelector("img");
    if (image) image.loading = "eager";
    clearPicture();
    // With reduced motion, a video runs only for a track chosen by hand.
    pictureAllowed = byHand || !lessMotion.matches;
    const hasVideo = Boolean(track.dataset.video) && pictureAllowed;
    player.classList.toggle("has-video", hasVideo);
    if (hasVideo) {
      picture.setAttribute("aria-label", `Music video for ${track.querySelector(".track-name").textContent}`);
      art.append(picture);
    }
    title.textContent = track.querySelector(".track-name").textContent;
    album.textContent = track.querySelector(".track-album")?.textContent ?? "";
    album.hidden = !album.textContent;
    note.textContent = track.dataset.note ?? "";
    note.hidden = !note.textContent;
    link.hidden = !track.dataset.url;
    if (track.dataset.url) link.href = track.dataset.url;
    else link.removeAttribute("href");
    audio.src = track.getAttribute("href");
    audio.setAttribute("aria-label", title.textContent);
    length.textContent = clock(track.dataset.duration);
    const d = shape(peaks[track.dataset.slug]);
    paths.forEach(path => path.setAttribute("d", d));
    showProgress();
    if (start) audio.play();
    if (hasVideo && byHand) {
      player.scrollIntoView({ block: "nearest", behavior: lessMotion.matches ? "auto" : "smooth" });
    }
  }

  for (const [index, track] of tracks.entries()) {
    track.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      if (index === current && audio.currentSrc) audio.paused ? audio.play() : audio.pause();
      else choose(index, true, true);
    });
  }
  play.addEventListener("click", () => (audio.paused ? audio.play() : audio.pause()));
  player.querySelector("#prev").addEventListener("click", () => {
    if (audio.currentTime > 3) audio.currentTime = 0;
    else choose(current - 1, !audio.paused, true);
  });
  player.querySelector("#next").addEventListener("click", () => choose(current + 1, !audio.paused, true));
  seek.addEventListener("input", () => {
    const total = duration();
    if (!total) return;
    if (!audio.currentSrc || audio.readyState === 0) audio.load();
    audio.currentTime = (seek.value / 1000) * total;
    showProgress();
  });
  audio.addEventListener("timeupdate", showProgress);
  for (const type of ["timeupdate", "play", "playing", "pause", "seeked"]) audio.addEventListener(type, followAudio);
  audio.addEventListener("loadedmetadata", () => (length.textContent = clock(audio.duration)));
  audio.addEventListener("ended", () => choose(current + 1, true));
  for (const type of ["play", "pause"]) {
    audio.addEventListener(type, () => {
      const playing = !audio.paused;
      player.classList.toggle("is-playing", playing);
      play.setAttribute("aria-label", playing ? "Pause" : "Play");
      tracks[current].classList.toggle("is-playing", playing);
    });
  }

  choose(0, false);
  fetch("media/music/peaks.json?v=video")
    .then(response => response.json())
    .then(data => {
      peaks = data;
      const d = shape(peaks[tracks[current].dataset.slug]);
      paths.forEach(path => path.setAttribute("d", d));
    })
    .catch(() => wave.classList.add("no-peaks"));
}
