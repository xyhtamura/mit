"use strict";
// Runs the vendored Metachamber engine off the page's main thread.
importScripts("vendor/gap-map.js?v=1", "vendor/engine.js?v=1");
// gap-map.js declares analyzeGapMap as a global, so the engine is used through its namespace.
const DSP = self.MetachamberDSP;

let source = null, sampleRate = 0, gapMap = null;

self.onmessage = e => {
  const { id, mono, rate, params } = e.data;
  try {
    if (mono) {
      source = mono;
      sampleRate = rate;
      gapMap = DSP.analyzeGapMap({ channels: [source], sampleRate });
    }
    const p = DSP.validateParams(params);
    const events = p.stance === "off" ? [] : DSP.solveGapMap(gapMap, p);
    // renderMetachamber may keep references to its input, so give it a copy.
    const result = DSP.renderMetachamber({ sourceChannels: [source.slice()], sampleRate, events, params: p });
    const gaps = gapMap.events
      .filter(ev => ev.silenceGapSamples != null)
      .map(ev => [ev.releaseSample, ev.nextOnsetSample]);
    self.postMessage({ id, ok: true, channels: result.channels, meta: result.meta, gaps },
      result.channels.map(c => c.buffer));
  } catch (error) {
    self.postMessage({ id, ok: false, error: (error && error.message) || String(error) });
  }
};
