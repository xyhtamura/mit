// Control bar for every video on the page, with playback speed. Each video
// keeps the browser's controls in the HTML until this module has taken over.
const intro = document.querySelector("#intro-video");
const template = intro.closest(".shell").querySelector(".player-bar").cloneNode(true);

const clock = seconds => {
  const whole = Math.floor(seconds || 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

function attach(video, player, bar) {
  const play = bar.querySelector(".bar-play");
  const seek = bar.querySelector(".bar-seek");
  const time = bar.querySelector(".bar-time");
  const speed = bar.querySelector(".bar-speed select");
  const captions = bar.querySelector(".bar-captions");
  const mute = bar.querySelector(".bar-mute");
  const volume = bar.querySelector(".bar-volume");
  const full = bar.querySelector(".bar-full");

  function showTime(position = video.currentTime) {
    const length = video.duration || 0;
    seek.disabled = !length;
    seek.max = length || 1;
    seek.value = position;
    seek.style.setProperty("--played", length ? position / length : 0);
    seek.setAttribute("aria-valuetext", `${clock(position)} of ${clock(length)}`);
    // A clip that has not loaded has no length to show yet.
    time.textContent = `${clock(position)} / ${length ? clock(length) : "–:––"}`;
  }

  // Follow the playhead every frame while playing, so the bar glides.
  let frame = 0;
  function follow() {
    showTime();
    frame = video.paused ? 0 : requestAnimationFrame(follow);
  }

  function showPlayState() {
    const playing = !video.paused && !video.ended;
    play.dataset.playing = playing;
    play.setAttribute("aria-label", playing ? "Pause" : "Play");
    if (playing && !frame) frame = requestAnimationFrame(follow);
  }

  const toggle = () => {
    if (video.paused || video.ended) video.play().catch(() => {});
    else video.pause();
  };

  function jump(by) {
    if (!video.duration) return;
    video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + by));
  }

  // defaultPlaybackRate carries the speed over when the page swaps cuts.
  function setSpeed(rate) {
    video.defaultPlaybackRate = rate;
    video.playbackRate = rate;
  }

  const captionTrack = () => [...video.textTracks].find(track => track.kind === "captions");

  function showCaptionState() {
    const track = captionTrack();
    captions.disabled = !track;
    captions.setAttribute("aria-pressed", track?.mode === "showing");
  }

  function toggleCaptions() {
    const track = captionTrack();
    if (track) track.mode = track.mode === "showing" ? "disabled" : "showing";
  }

  function showVolume() {
    const silent = video.muted || video.volume === 0;
    mute.dataset.muted = silent;
    mute.setAttribute("aria-label", silent ? "Unmute" : "Mute");
    volume.value = video.muted ? 0 : video.volume;
    volume.style.setProperty("--played", volume.value);
  }

  const toggleMute = () => {
    video.muted = !(video.muted || video.volume === 0);
    if (!video.muted && video.volume === 0) video.volume = 0.7;
  };

  // The whole player goes full screen, so the links over the video stay with it.
  // iPhone has no element full screen and gets the system video player.
  function toggleFull() {
    if (document.fullscreenElement === player) document.exitFullscreen();
    else if (player.requestFullscreen) player.requestFullscreen().catch(() => {});
    else video.webkitEnterFullscreen?.();
  }

  // The controls sit under the picture, so bring the whole player on screen.
  player.querySelector(".intro-play")?.addEventListener("click", () => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    player.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  });

  play.addEventListener("click", toggle);
  video.addEventListener("click", toggle);
  seek.addEventListener("input", () => {
    video.currentTime = Number(seek.value);
    showTime(Number(seek.value));
  });
  speed.addEventListener("change", () => setSpeed(Number(speed.value)));
  captions.addEventListener("click", toggleCaptions);
  mute.addEventListener("click", toggleMute);
  volume.addEventListener("input", () => {
    video.volume = Number(volume.value);
    video.muted = video.volume === 0;
  });
  full.addEventListener("click", toggleFull);

  for (const event of ["play", "pause", "ended", "emptied"]) video.addEventListener(event, showPlayState);
  for (const event of ["loadedmetadata", "durationchange", "timeupdate", "seeked"]) {
    video.addEventListener(event, () => showTime());
  }
  video.addEventListener("ratechange", () => { speed.value = String(video.playbackRate); });
  video.addEventListener("volumechange", showVolume);
  video.addEventListener("loadedmetadata", () => {
    if (video !== intro) player.style.setProperty("--video-ratio", video.videoWidth / video.videoHeight);
  });
  video.textTracks.addEventListener("addtrack", showCaptionState);
  video.textTracks.addEventListener("change", showCaptionState);
  document.addEventListener("fullscreenchange", () => {
    full.setAttribute("aria-label", document.fullscreenElement === player ? "Exit full screen" : "Full screen");
  });

  player.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    // Sliders, the speed list, buttons, and links keep their own keys.
    if (event.target.matches("input, select")) return;
    if (event.key === " " && event.target.matches("button, a")) return;
    const rates = [...speed.options].map(option => Number(option.value));
    const step = by => {
      const next = rates.indexOf(video.playbackRate) + by;
      if (rates[next]) setSpeed(rates[next]);
    };
    const action = {
      " ": toggle, k: toggle, m: toggleMute, c: toggleCaptions, f: toggleFull,
      ArrowLeft: () => jump(-5), ArrowRight: () => jump(5),
      "<": () => step(-1), ">": () => step(1),
    }[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });

  video.controls = false;
  video.tabIndex = 0;
  bar.hidden = false;
  showPlayState();
  showTime();
  showVolume();
  showCaptionState();
}

attach(intro, intro.closest(".shell"), intro.closest(".shell").querySelector(".player-bar"));

for (const video of document.querySelectorAll(".talkie video")) {
  const shell = document.createElement("div");
  shell.className = "shell";
  const screen = document.createElement("div");
  screen.className = "screen";
  const bar = template.cloneNode(true);
  video.before(shell);
  screen.append(video);
  shell.append(screen, bar);
  attach(video, shell, bar);
}
