// vendored: sgueltch/pixel-lesions/engine.js @ fac626f sha256 94a6ee6bce108ddadb67640217f4ae336c74246b981445f4b6136281f1683313
// Do not edit. Refresh with mitportfolio/scripts/vendor_demo_engines.py.
/**
 * Pixel Lesions — Engine & Cartridge Module
 * Organic pixel corruption instrument: lesion growth, sorting, and image mutation.
 *
 * UMD module for browser and Node.js headless environments.
 */
(function (root, factory) {
  if (typeof module === "object" && typeof module.exports === "object") {
    module.exports = factory();
  } else if (typeof define === "function" && define.amd) {
    define([], factory);
  } else {
    const exports = factory();
    root.PixelLesions = exports;
    root.availableGrowths = exports.availableGrowths;
    root.availableEffects = exports.availableEffects;
    root.getPixelColor = exports.getPixelColor;
    root.colorDistance = exports.colorDistance;
    root.getBrightness = exports.getBrightness;
    root.rgbToHsl = exports.rgbToHsl;
    root.getHue = exports.getHue;
    root.getSaturation = exports.getSaturation;
    root.getSortFunction = exports.getSortFunction;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // ── PRNG ──────────────────────────────────────────────────────────────────
  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── Helper functions ───────────────────────────────────────────────────────
  function getPixelColor(x, y, imageData) {
    const i = (y * imageData.width + x) * 4;
    return {
      r: imageData.data[i],
      g: imageData.data[i + 1],
      b: imageData.data[i + 2],
      a: imageData.data[i + 3]
    };
  }

  function colorDistance(c1, c2) {
    const dr = c1.r - c2.r;
    const dg = c1.g - c2.g;
    const db = c1.b - c2.b;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }

  function getBrightness(r, g, b) {
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    let l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        case b:
          h = (r - g) / d + 4;
          break;
      }
      h /= 6;
    }
    return [h, s, l];
  }

  function getHue(r, g, b) {
    return rgbToHsl(r, g, b)[0];
  }

  function getSaturation(r, g, b) {
    return rgbToHsl(r, g, b)[1];
  }

  function getSortFunction(criteria) {
    const fns = {
      brightness: (a, b) => getBrightness(a.r, a.g, a.b) - getBrightness(b.r, b.g, b.b),
      hue: (a, b) => getHue(a.r, a.g, a.b) - getHue(b.r, b.g, b.b),
      saturation: (a, b) => getSaturation(a.r, a.g, a.b) - getSaturation(b.r, b.g, b.b),
      red: (a, b) => a.r - b.r,
      green: (a, b) => a.g - b.g,
      blue: (a, b) => a.b - b.b
    };
    return fns[criteria] || fns.brightness;
  }

  // ── Growth Cartridge Factory ───────────────────────────────────────────────
  function createGrowths(rng = Math.random) {
    const growths = [];

    // 1. Lichen
    const LichenGrowth = {
      name: "Lichen",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold) {
        this.frontier = [[x, y]];
        this.infectedSet = new Set([`${x},${y}`]);
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
      },
      step(batchSize) {
        const newCoords = [];
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const ri = Math.floor(rng() * this.frontier.length);
          const current = this.frontier[ri];
          const last = this.frontier.pop();
          if (ri < this.frontier.length) this.frontier[ri] = last;
          const [cx, cy] = current;
          newCoords.push({ x: cx, y: cy });
          for (const [nx, ny] of [[cx, cy - 1], [cx, cy + 1], [cx - 1, cy], [cx + 1, cy]]) {
            const key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= this.imageData.width || ny >= this.imageData.height || this.infectedSet.has(key)) continue;
            const col = getPixelColor(nx, ny, this.imageData);
            const dr = this.seedColor.r - col.r, dg = this.seedColor.g - col.g, db = this.seedColor.b - col.b;
            if (dr * dr + dg * dg + db * db < this.threshold * this.threshold) {
              this.infectedSet.add(key);
              this.frontier.push([nx, ny]);
            }
          }
        }
        return { newCoords, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(LichenGrowth);

    // 2. Slime Mold (Biased)
    const BiasedGrowth = {
      name: "Slime Mold",
      showBiasControls: true,
      init(x, y, imageData, seedColor, threshold) {
        this.frontier = [[x, y]];
        this.infectedSet = new Set([`${x},${y}`]);
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
      },
      step(batchSize, options) {
        const { xBias = 0, yBias = 0 } = options || {};
        const newCoords = [];
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const ri = Math.floor(rng() * this.frontier.length);
          const [cx, cy] = this.frontier.splice(ri, 1)[0];
          newCoords.push({ x: cx, y: cy });
          const neighbors = [
            { pos: [cx, cy - 1], dir: "up" },
            { pos: [cx, cy + 1], dir: "down" },
            { pos: [cx - 1, cy], dir: "left" },
            { pos: [cx + 1, cy], dir: "right" }
          ];
          for (const { pos: [nx, ny], dir } of neighbors) {
            let p = 0.5;
            if (dir === "right") p += 0.5 * xBias;
            if (dir === "left") p -= 0.5 * xBias;
            if (dir === "down") p += 0.5 * yBias;
            if (dir === "up") p -= 0.5 * yBias;
            const key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= this.imageData.width || ny >= this.imageData.height || this.infectedSet.has(key)) continue;
            if (rng() < p) {
              const col = getPixelColor(nx, ny, this.imageData);
              if (colorDistance(this.seedColor, col) < this.threshold) {
                this.infectedSet.add(key);
                this.frontier.push([nx, ny]);
              }
            }
          }
        }
        return { newCoords, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(BiasedGrowth);

    // 3. Perivascular Crawl
    const PerivascularCrawl = {
      name: "Perivascular Crawl",
      showBiasControls: true,
      init(x, y, imageData, seedColor, threshold) {
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
        this.frontier = [[x, y]];
        this.infected = new Set([`${x},${y}`]);
      },
      step(batchSize, opts) {
        const { xBias = 0, yBias = 0 } = opts || {};
        const out = [];
        const H = this.imageData.height;
        const W = this.imageData.width;
        const sobelAt = (x, y) => {
          const s = (dx, dy) => {
            const xx = Math.min(W - 1, Math.max(0, x + dx));
            const yy = Math.min(H - 1, Math.max(0, y + dy));
            const c = getPixelColor(xx, yy, this.imageData);
            return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
          };
          const gx = -s(-1, -1) - 2 * s(-1, 0) - s(-1, 1) + s(1, -1) + 2 * s(1, 0) + s(1, 1);
          const gy = -s(-1, -1) - 2 * s(0, -1) - s(1, -1) + s(-1, 1) + 2 * s(0, 1) + s(1, 1);
          return Math.sqrt(gx * gx + gy * gy) / 1024;
        };
        const neighbors = [[1, 0, "r"], [-1, 0, "l"], [0, 1, "d"], [0, -1, "u"]];
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          const [cx, cy] = this.frontier.splice(Math.floor(rng() * this.frontier.length), 1)[0];
          out.push({ x: cx, y: cy });
          for (const [dx, dy, dir] of neighbors) {
            const nx = cx + dx, ny = cy + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || this.infected.has(key)) continue;
            const col = getPixelColor(nx, ny, this.imageData);
            if (colorDistance(this.seedColor, col) < this.threshold) {
              let p = 0.4 + 0.6 * sobelAt(nx, ny);
              if (dir === "r") p += 0.5 * xBias;
              if (dir === "l") p -= 0.5 * xBias;
              if (dir === "d") p += 0.5 * yBias;
              if (dir === "u") p -= 0.5 * yBias;
              if (rng() < Math.max(0, Math.min(1, p))) {
                this.infected.add(key);
                this.frontier.push([nx, ny]);
              }
            }
          }
        }
        return { newCoords: out, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(PerivascularCrawl);

    // 4. Sheet Delamination
    const SheetDelamination = {
      name: "Sheet Delamination",
      showBiasControls: false,
      _perm(x, y) {
        return (
          Math.sin(x * 0.071 + 1.3) * Math.cos(y * 0.086 + 0.7) * 0.55 +
          Math.sin(x * 0.031 + 4.1) * Math.cos(y * 0.043 + 2.9) * 0.45
        );
      },
      init(x, y, imageData, seedColor, threshold) {
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
        this.infected = new Set([`${x},${y}`]);
        this._step = 0;
        this.queue = [[this._perm(x, y), x, y]];
      },
      step(batchSize) {
        const out = [];
        const W = this.imageData.width;
        const H = this.imageData.height;
        const dirs8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
        this._step++;
        if (this._step % 4 === 0) this.queue.sort((a, b) => a[0] - b[0]);
        const take = Math.min(this.queue.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.queue.length) break;
          const [, cx, cy] = this.queue.pop();
          out.push({ x: cx, y: cy });
          for (const [dx, dy] of dirs8) {
            const nx = cx + dx, ny = cy + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || this.infected.has(key)) continue;
            const c = getPixelColor(nx, ny, this.imageData);
            if (colorDistance(this.seedColor, c) < this.threshold) {
              this.infected.add(key);
              this.queue.push([this._perm(nx, ny) + rng() * 0.12, nx, ny]);
            }
          }
        }
        return { newCoords: out, isDone: this.queue.length === 0 };
      }
    };
    growths.push(SheetDelamination);

    // 5. Mycelial Rot
    const MycelialRot = {
      name: "Mycelial Rot",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold) {
        this.frontier = [{ x, y, dirX: 0, dirY: 1 }];
        this.infectedSet = new Set([`${x},${y}`]);
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
      },
      step(batchSize) {
        const newCoords = [];
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const ri = Math.floor(rng() * this.frontier.length);
          const current = this.frontier[ri];
          const last = this.frontier.pop();
          if (ri < this.frontier.length) this.frontier[ri] = last;
          newCoords.push({ x: current.x, y: current.y });
          const directions = [];
          if (rng() < 0.7 && (current.dirX !== 0 || current.dirY !== 0)) {
            directions.push([current.dirX, current.dirY]);
          } else {
            directions.push([0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]);
          }
          for (const [dx, dy] of directions) {
            const nx = current.x + dx, ny = current.y + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= this.imageData.width || ny >= this.imageData.height || this.infectedSet.has(key)) continue;
            const col = getPixelColor(nx, ny, this.imageData);
            const dr = this.seedColor.r - col.r, dg = this.seedColor.g - col.g, db = this.seedColor.b - col.b;
            if (dr * dr + dg * dg + db * db < this.threshold * this.threshold) {
              this.infectedSet.add(key);
              this.frontier.push({ x: nx, y: ny, dirX: dx, dirY: dy });
            }
          }
        }
        return { newCoords, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(MycelialRot);

    // 6. Coral Polyp
    const CoralPolyp = {
      name: "Coral Polyp",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold) {
        this.cx = x;
        this.cy = y;
        this.frontier = [[x, y]];
        this.infected = new Set([`${x},${y}`]);
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
      },
      step(batchSize) {
        const out = [];
        const W = this.imageData.width;
        const H = this.imageData.height;
        const dirs8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const ri = Math.floor(rng() * this.frontier.length);
          const [cx, cy] = this.frontier.splice(ri, 1)[0];
          out.push({ x: cx, y: cy });
          for (const [dx, dy] of dirs8) {
            const nx = cx + dx, ny = cy + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || this.infected.has(key)) continue;
            const dist = Math.sqrt((nx - this.cx) ** 2 + (ny - this.cy) ** 2);
            const porosity = 0.5 + 0.5 * Math.sin(dist * 0.38) * Math.cos(dist * 0.22 + 0.8);
            if (rng() > Math.max(0.15, porosity)) continue;
            const col = getPixelColor(nx, ny, this.imageData);
            if (colorDistance(this.seedColor, col) < this.threshold) {
              this.infected.add(key);
              this.frontier.push([nx, ny]);
            }
          }
        }
        return { newCoords: out, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(CoralPolyp);

    // 7. Spore Cloud
    const SporeCloud = {
      name: "Spore Cloud",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold) {
        this.frontier = [[x, y]];
        this.infected = new Set([`${x},${y}`]);
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
      },
      step(batchSize) {
        const out = [];
        const W = this.imageData.width;
        const H = this.imageData.height;
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const ri = Math.floor(rng() * this.frontier.length);
          const [cx, cy] = this.frontier.splice(ri, 1)[0];
          out.push({ x: cx, y: cy });
          for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
            const nx = cx + dx, ny = cy + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || this.infected.has(key)) continue;
            const col = getPixelColor(nx, ny, this.imageData);
            if (colorDistance(this.seedColor, col) < this.threshold) {
              this.infected.add(key);
              this.frontier.push([nx, ny]);
            }
          }
          if (rng() < 0.035) {
            const angle = rng() * Math.PI * 2;
            const dist = 8 + rng() * 24;
            const sx = Math.round(cx + Math.cos(angle) * dist);
            const sy = Math.round(cy + Math.sin(angle) * dist);
            const key = `${sx},${sy}`;
            if (sx >= 0 && sy >= 0 && sx < W && sy < H && !this.infected.has(key)) {
              const col = getPixelColor(sx, sy, this.imageData);
              if (colorDistance(this.seedColor, col) < this.threshold) {
                this.infected.add(key);
                this.frontier.push([sx, sy]);
              }
            }
          }
        }
        return { newCoords: out, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(SporeCloud);

    // 8. Vascular Dendrite
    const VascularDendrite = {
      name: "Vascular Dendrite",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold) {
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
        this.infected = new Set([`${x},${y}`]);
        this.tips = [];
        for (let i = 0; i < 5; i++) {
          const angle = (Math.PI * 2 * i / 5) + (rng() - 0.5) * 0.9;
          this.tips.push({ fx: x, fy: y, angle, energy: 55 + Math.floor(rng() * 45) });
        }
      },
      step(batchSize) {
        const out = [];
        const W = this.imageData.width;
        const H = this.imageData.height;
        const nextTips = [];

        for (const tip of this.tips) {
          if (tip.energy <= 0) continue;
          const newAngle = tip.angle + (rng() - 0.5) * 0.33;
          const nfx = tip.fx + Math.cos(newAngle);
          const nfy = tip.fy + Math.sin(newAngle);
          const nx = Math.round(nfx);
          const ny = Math.round(nfy);
          const key = `${nx},${ny}`;

          if (nx >= 0 && ny >= 0 && nx < W && ny < H) {
            if (!this.infected.has(key)) {
              const col = getPixelColor(nx, ny, this.imageData);
              if (colorDistance(this.seedColor, col) < this.threshold) {
                this.infected.add(key);
                out.push({ x: nx, y: ny });
                nextTips.push({ fx: nfx, fy: nfy, angle: newAngle, energy: tip.energy - 1 });
                if (rng() < 0.09) {
                  const sign = rng() < 0.5 ? 1 : -1;
                  const branchAngle = newAngle + sign * (0.85 + rng() * 0.75);
                  nextTips.push({ fx: nfx, fy: nfy, angle: branchAngle, energy: Math.floor(tip.energy * 0.50) });
                }
              } else {
                nextTips.push({ fx: tip.fx, fy: tip.fy, angle: newAngle + (rng() - 0.5) * 1.6, energy: tip.energy - 1 });
              }
            } else {
              nextTips.push({ fx: nfx, fy: nfy, angle: newAngle + (rng() - 0.5) * 0.5, energy: tip.energy - 1 });
            }
          } else {
            nextTips.push({ ...tip, angle: tip.angle + Math.PI * (0.5 + rng() * 0.5), energy: tip.energy - 2 });
          }
        }
        this.tips = nextTips.filter(t => t.energy > 0);
        return { newCoords: out, isDone: this.tips.length === 0 };
      }
    };
    growths.push(VascularDendrite);

    // 9. Osmotic Pressure
    const OsmoticPressure = {
      name: "Osmotic Pressure",
      showBiasControls: false,
      _noise(x, y) {
        return (
          Math.sin(x * 0.061 + 2.3) * Math.cos(y * 0.074 + 1.1) * 18 +
          Math.sin(x * 0.028 + 5.7) * Math.cos(y * 0.036 + 4.2) * 12
        );
      },
      init(x, y, imageData, seedColor, threshold) {
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
        this._step = 0;
        const sc = getPixelColor(x, y, imageData);
        const p = getBrightness(sc.r, sc.g, sc.b) + this._noise(x, y);
        this.frontier = [[p, x, y]];
        this.infected = new Set([`${x},${y}`]);
      },
      step(batchSize) {
        const out = [];
        const W = this.imageData.width;
        const H = this.imageData.height;
        const dirs8 = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
        this._step++;
        if (this._step % 4 === 0) this.frontier.sort((a, b) => a[0] - b[0]);
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const [, cx, cy] = this.frontier.pop();
          out.push({ x: cx, y: cy });
          for (const [dx, dy] of dirs8) {
            const nx = cx + dx, ny = cy + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || this.infected.has(key)) continue;
            const col = getPixelColor(nx, ny, this.imageData);
            if (colorDistance(this.seedColor, col) < this.threshold) {
              this.infected.add(key);
              const p = getBrightness(col.r, col.g, col.b) + this._noise(nx, ny) + rng() * 7;
              this.frontier.push([p, nx, ny]);
            }
          }
        }
        return { newCoords: out, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(OsmoticPressure);

    // 10. Reaction-Diffusion
    const ReactionDiffusionGrowth = {
      name: "Reaction-Diffusion",
      showBiasControls: false,
      init(startX, startY, imageData, seedColor, threshold) {
        const W = imageData.width;
        const H = imageData.height;
        this.width = W;
        this.height = H;
        this.imageData = imageData;
        this.u = new Float32Array(W * H).fill(1.0);
        this.v = new Float32Array(W * H);

        const seedRadius = 3;
        for (let dy = -seedRadius; dy <= seedRadius; dy++) {
          for (let dx = -seedRadius; dx <= seedRadius; dx++) {
            const px = startX + dx;
            const py = startY + dy;
            if (px >= 0 && px < W && py >= 0 && py < H) {
              if (dx * dx + dy * dy <= seedRadius * seedRadius) {
                this.v[py * W + px] = 1.0;
              }
            }
          }
        }

        this.infectedSet = new Set();
        this.pendingSet = new Set();
        this.pendingCoords = [];
        this.bbox = {
          minX: Math.max(0, startX - 12),
          minY: Math.max(0, startY - 12),
          maxX: Math.min(W - 1, startX + 12),
          maxY: Math.min(H - 1, startY + 12)
        };

        const recipes = [
          { F: 0.037, k: 0.060 },
          { F: 0.0545, k: 0.062 },
          { F: 0.025, k: 0.053 },
          { F: 0.029, k: 0.057 }
        ];
        const recipe = recipes[Math.floor(rng() * recipes.length)];
        this.F = recipe.F;
        this.k = recipe.k;
        this.Du = 0.16;
        this.Dv = 0.08;
        this.dt = 1.0;
        this.stepsWithoutGrowth = 0;
      },
      step(batchSize) {
        const newCoords = [];
        while (this.pendingCoords.length > 0 && newCoords.length < batchSize) {
          const coord = this.pendingCoords.pop();
          const key = `${coord.x},${coord.y}`;
          if (!this.infectedSet.has(key)) {
            this.infectedSet.add(key);
            newCoords.push(coord);
          }
        }

        if (newCoords.length < batchSize) {
          const W = this.width;
          const H = this.height;
          const iterations = 6;

          for (let iter = 0; iter < iterations; iter++) {
            const nextU = new Float32Array(this.u);
            const nextV = new Float32Array(this.v);

            let nextMinX = this.bbox.minX;
            let nextMinY = this.bbox.minY;
            let nextMaxX = this.bbox.maxX;
            let nextMaxY = this.bbox.maxY;

            for (let y = this.bbox.minY; y <= this.bbox.maxY; y++) {
              for (let x = this.bbox.minX; x <= this.bbox.maxX; x++) {
                const idx = y * W + x;
                const uVal = this.u[idx];
                const vVal = this.v[idx];

                const uTop = y > 0 ? this.u[idx - W] : uVal;
                const uBottom = y < H - 1 ? this.u[idx + W] : uVal;
                const uLeft = x > 0 ? this.u[idx - 1] : uVal;
                const uRight = x < W - 1 ? this.u[idx + 1] : uVal;
                const lapU = uTop + uBottom + uLeft + uRight - 4 * uVal;

                const vTop = y > 0 ? this.v[idx - W] : vVal;
                const vBottom = y < H - 1 ? this.v[idx + W] : vVal;
                const vLeft = x > 0 ? this.v[idx - 1] : vVal;
                const vRight = x < W - 1 ? this.v[idx + 1] : vVal;
                const lapV = vTop + vBottom + vLeft + vRight - 4 * vVal;

                const uv2 = uVal * vVal * vVal;
                const nu = uVal + (this.Du * lapU - uv2 + this.F * (1.0 - uVal)) * this.dt;
                const nv = vVal + (this.Dv * lapV + uv2 - (this.F + this.k) * vVal) * this.dt;

                nextU[idx] = Math.max(0, Math.min(1.0, nu));
                nextV[idx] = Math.max(0, Math.min(1.0, nv));

                if (nextV[idx] > 0.1) {
                  if (x - 2 < nextMinX) nextMinX = Math.max(0, x - 2);
                  if (x + 2 > nextMaxX) nextMaxX = Math.min(W - 1, x + 2);
                  if (y - 2 < nextMinY) nextMinY = Math.max(0, y - 2);
                  if (y + 2 > nextMaxY) nextMaxY = Math.min(H - 1, y + 2);
                }
              }
            }

            this.u = nextU;
            this.v = nextV;
            this.bbox = { minX: nextMinX, minY: nextMinY, maxX: nextMaxX, maxY: nextMaxY };
          }

          let foundNew = false;
          for (let y = this.bbox.minY; y <= this.bbox.maxY; y++) {
            for (let x = this.bbox.minX; x <= this.bbox.maxX; x++) {
              const idx = y * W + x;
              if (this.v[idx] > 0.25) {
                const key = `${x},${y}`;
                if (!this.infectedSet.has(key) && !this.pendingSet.has(key)) {
                  foundNew = true;
                  this.pendingSet.add(key);
                  this.pendingCoords.push({ x, y });
                }
              }
            }
          }

          if (!foundNew) {
            this.stepsWithoutGrowth++;
          } else {
            this.stepsWithoutGrowth = 0;
          }

          while (this.pendingCoords.length > 0 && newCoords.length < batchSize) {
            const coord = this.pendingCoords.pop();
            const key = `${coord.x},${coord.y}`;
            if (!this.infectedSet.has(key)) {
              this.infectedSet.add(key);
              newCoords.push(coord);
            }
          }
        }

        const isDone = this.pendingCoords.length === 0 && this.stepsWithoutGrowth > 25;
        return { newCoords, isDone };
      }
    };
    growths.push(ReactionDiffusionGrowth);

    // 11. DLA (Fractal Frost)
    const DLAGrowth = {
      name: "DLA (Fractal Frost)",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold) {
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
        this.infected = new Set([`${x},${y}`]);
        this.minX = x;
        this.maxX = x;
        this.minY = y;
        this.maxY = y;
        this.width = imageData.width;
        this.height = imageData.height;
      },
      step(batchSize) {
        const out = [];
        const W = this.width;
        const H = this.height;
        const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        let attempts = 0;
        const maxAttempts = batchSize * 15;

        while (out.length < batchSize && attempts < maxAttempts) {
          attempts++;
          const pad = 12;
          const rx = Math.floor(rng() * (this.maxX - this.minX + pad * 2)) + this.minX - pad;
          const ry = Math.floor(rng() * (this.maxY - this.minY + pad * 2)) + this.minY - pad;

          let wx = Math.max(0, Math.min(W - 1, rx));
          let wy = Math.max(0, Math.min(H - 1, ry));

          if (this.infected.has(`${wx},${wy}`)) continue;

          for (let step = 0; step < 20; step++) {
            const dir = dirs[Math.floor(rng() * dirs.length)];
            const nx = wx + dir[0];
            const ny = wy + dir[1];

            if (nx < 0 || ny < 0 || nx >= W || ny >= H) break;

            let touch = false;
            for (const [dx, dy] of dirs) {
              if (this.infected.has(`${nx + dx},${ny + dy}`)) {
                touch = true;
                break;
              }
            }

            if (touch) {
              const c = getPixelColor(nx, ny, this.imageData);
              if (colorDistance(this.seedColor, c) < this.threshold) {
                const key = `${nx},${ny}`;
                this.infected.add(key);
                out.push({ x: nx, y: ny });
                if (nx < this.minX) this.minX = nx;
                if (nx > this.maxX) this.maxX = nx;
                if (ny < this.minY) this.minY = ny;
                if (ny > this.maxY) this.maxY = ny;
                break;
              }
            }
            wx = nx;
            wy = ny;
          }
        }
        return { newCoords: out, isDone: out.length === 0 && attempts >= maxAttempts };
      }
    };
    growths.push(DLAGrowth);

    // 12. Flow Field
    const FlowFieldGrowth = {
      name: "Flow Field",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold) {
        this.frontier = [[x, y]];
        this.infected = new Set([`${x},${y}`]);
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
      },
      _vector(x, y) {
        const angle = Math.sin(x * 0.045 + 1.2) * Math.cos(y * 0.038 + 2.4) * Math.PI * 2;
        return [Math.cos(angle), Math.sin(angle)];
      },
      step(batchSize) {
        const out = [];
        const W = this.imageData.width;
        const H = this.imageData.height;
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const ri = Math.floor(rng() * this.frontier.length);
          const [cx, cy] = this.frontier.splice(ri, 1)[0];
          out.push({ x: cx, y: cy });
          const [vx, vy] = this._vector(cx, cy);
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
          for (const [dx, dy] of dirs) {
            const nx = cx + dx, ny = cy + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || this.infected.has(key)) continue;
            const dot = dx * vx + dy * vy;
            const prob = 0.35 + 0.45 * dot;
            if (rng() < Math.max(0.1, prob)) {
              const col = getPixelColor(nx, ny, this.imageData);
              if (colorDistance(this.seedColor, col) < this.threshold) {
                this.infected.add(key);
                this.frontier.push([nx, ny]);
              }
            }
          }
        }
        return { newCoords: out, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(FlowFieldGrowth);

    // 13. Fate Growth
    const FateGrowth = {
      name: "Fate Growth",
      showBiasControls: false,
      init(x, y, imageData, seedColor, threshold, donorImageData) {
        const candidates = growths.filter(g => g.name !== "Fate Growth");
        this.chosen = candidates[Math.floor(rng() * candidates.length)];
        this.chosen.init(x, y, imageData, seedColor, threshold, donorImageData);
      },
      step(batchSize, opts) {
        return this.chosen ? this.chosen.step(batchSize, opts) : { newCoords: [], isDone: true };
      }
    };
    growths.push(FateGrowth);

    // 14. Carrier
    const CarrierGrowth = {
      name: "Carrier",
      showBiasControls: false,
      requiresDonor: true,
      init(x, y, imageData, seedColor, threshold, donorImageData) {
        this.frontier = [[x, y]];
        this.infected = new Set([`${x},${y}`]);
        this.imageData = imageData;
        this.seedColor = seedColor;
        this.threshold = threshold;
        this.donorImageData = donorImageData;
      },
      step(batchSize) {
        const out = [];
        const W = this.imageData.width;
        const H = this.imageData.height;
        const take = Math.min(this.frontier.length, batchSize);
        for (let i = 0; i < take; i++) {
          if (!this.frontier.length) break;
          const ri = Math.floor(rng() * this.frontier.length);
          const [cx, cy] = this.frontier.splice(ri, 1)[0];
          out.push({ x: cx, y: cy });
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            const nx = cx + dx, ny = cy + dy, key = `${nx},${ny}`;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || this.infected.has(key)) continue;

            let p = 0.5;
            if (this.donorImageData && nx < this.donorImageData.width && ny < this.donorImageData.height) {
              const dc = getPixelColor(nx, ny, this.donorImageData);
              const b = getBrightness(dc.r, dc.g, dc.b) / 255;
              p = 0.15 + 0.85 * b;
            }

            if (rng() < p) {
              const col = getPixelColor(nx, ny, this.imageData);
              if (colorDistance(this.seedColor, col) < this.threshold) {
                this.infected.add(key);
                this.frontier.push([nx, ny]);
              }
            }
          }
        }
        return { newCoords: out, isDone: this.frontier.length === 0 };
      }
    };
    growths.push(CarrierGrowth);

    return growths;
  }

  // ── Effect Cartridge Factory ───────────────────────────────────────────────
  function createEffects(rng = Math.random) {
    const effects = [];

    // 1. Gradient Sort
    const GradientSort = {
      name: "Gradient Sort",
      showOptions: true,
      apply(lesionCoords, imageData, options = {}) {
        const { sortCriteria = "brightness", isReversed = false } = options;
        const pixels = lesionCoords.map(coord => {
          const c = getPixelColor(coord.x, coord.y, imageData);
          return { r: c.r, g: c.g, b: c.b };
        });
        pixels.sort(getSortFunction(sortCriteria));
        if (isReversed) pixels.reverse();
        return pixels;
      }
    };
    effects.push(GradientSort);

    // 2. Fate Sort
    const FateSort = {
      name: "Fate Sort",
      showOptions: false,
      showFate: true,
      _criteria: "brightness",
      _reversed: false,
      _strainNames: ["brightness", "hue", "saturation", "red", "green", "blue"],
      onLesionStart() {
        this._criteria = this._strainNames[Math.floor(rng() * this._strainNames.length)];
        this._reversed = rng() < 0.5;
      },
      apply(lesionCoords, imageData) {
        const pixels = lesionCoords.map(coord => {
          const c = getPixelColor(coord.x, coord.y, imageData);
          return { r: c.r, g: c.g, b: c.b };
        });
        pixels.sort(getSortFunction(this._criteria));
        if (this._reversed) pixels.reverse();
        return pixels;
      }
    };
    effects.push(FateSort);

    // 3. Pixel Shuffle
    const PixelShuffle = {
      name: "Pixel Shuffle",
      showOptions: false,
      apply(lesionCoords, imageData) {
        const pixels = lesionCoords.map(coord => {
          const c = getPixelColor(coord.x, coord.y, imageData);
          return { r: c.r, g: c.g, b: c.b };
        });
        for (let i = pixels.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const tmp = pixels[i];
          pixels[i] = pixels[j];
          pixels[j] = tmp;
        }
        return pixels;
      }
    };
    effects.push(PixelShuffle);

    // 4. Viscous Smear
    const ViscousSmear = {
      name: "Viscous Smear",
      showOptions: false,
      apply(lesionCoords, imageData) {
        const W = imageData.width;
        const sortedCoords = [...lesionCoords].sort((a, b) => a.y - b.y);
        const pixels = sortedCoords.map(coord => {
          const sy = Math.max(0, coord.y - Math.floor(rng() * 3));
          const sx = Math.max(0, Math.min(W - 1, coord.x + Math.floor(rng() * 3) - 1));
          const col = getPixelColor(sx, sy, imageData);
          return {
            r: Math.min(255, col.r + 2),
            g: Math.max(0, col.g - 1),
            b: Math.max(0, col.b - 3)
          };
        });
        const remapped = [];
        const used = new Set();
        lesionCoords.forEach(orig => {
          for (let k = 0; k < sortedCoords.length; k++) {
            if (!used.has(k) && sortedCoords[k].x === orig.x && sortedCoords[k].y === orig.y) {
              remapped.push(pixels[k]);
              used.add(k);
              break;
            }
          }
        });
        return remapped;
      }
    };
    effects.push(ViscousSmear);

    // 5. Chromatic Seep
    const ChromaticSeep = {
      name: "Chromatic Seep",
      showOptions: false,
      apply(lesionCoords, imageData) {
        const W = imageData.width;
        const H = imageData.height;
        const data = imageData.data;
        const spread = Math.min(Math.ceil(lesionCoords.length / 300) + 1, 8);
        return lesionCoords.map(({ x, y }) => {
          const jitter = () => Math.floor(rng() * 2);
          const rx = Math.max(0, Math.min(W - 1, x - spread * 2 + jitter()));
          const ry = Math.max(0, Math.min(H - 1, y + spread + jitter()));
          const gx = Math.max(0, Math.min(W - 1, x + spread + jitter()));
          const gy = Math.max(0, Math.min(H - 1, y - spread + jitter()));
          const bx = Math.max(0, Math.min(W - 1, x + spread * 2 + jitter()));
          const by = Math.max(0, Math.min(H - 1, y + spread * 2 + jitter()));

          return {
            r: data[(ry * W + rx) * 4],
            g: data[(gy * W + gx) * 4 + 1],
            b: data[(by * W + bx) * 4 + 2]
          };
        });
      }
    };
    effects.push(ChromaticSeep);

    // 6. Rot Palette
    const RotPalette = {
      name: "Rot Palette",
      showOptions: false,
      apply(lesionCoords, imageData) {
        return lesionCoords.map(({ x, y }) => {
          const col = getPixelColor(x, y, imageData);
          const t = getBrightness(col.r, col.g, col.b) / 255;
          let r, g, b;
          if (t < 0.33) {
            const s = t / 0.33;
            r = Math.round(72 + s * (40 - 72));
            g = Math.round(8 + s * (115 - 8));
            b = Math.round(95 + s * (18 - 95));
          } else if (t < 0.67) {
            const s = (t - 0.33) / 0.34;
            r = Math.round(40 + s * (185 - 40));
            g = Math.round(115 + s * (210 - 115));
            b = Math.round(18 + s * (12 - 18));
          } else {
            const s = (t - 0.67) / 0.33;
            r = Math.round(185 + s * (235 - 185));
            g = Math.round(210 + s * (242 - 210));
            b = Math.round(12 + s * (185 - 12));
          }
          return { r: Math.min(255, r), g: Math.min(255, g), b: Math.min(255, b) };
        });
      }
    };
    effects.push(RotPalette);

    // 7. Radial Sort
    const RadialSort = {
      name: "Radial Sort",
      showOptions: true,
      apply(lesionCoords, imageData, options = {}) {
        if (!lesionCoords.length) return [];
        const { sortCriteria = "brightness", isReversed = false } = options;
        const N = lesionCoords.length;

        let cx = 0, cy = 0;
        for (const c of lesionCoords) { cx += c.x; cy += c.y; }
        cx /= N; cy /= N;

        const N_SECTORS = 20;
        const sectors = Array.from({ length: N_SECTORS }, () => []);
        lesionCoords.forEach((c, i) => {
          const angle = Math.atan2(c.y - cy, c.x - cx);
          const si = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * N_SECTORS) % N_SECTORS;
          sectors[si].push(i);
        });

        const fn = getSortFunction(sortCriteria);
        const result = new Array(N);
        sectors.forEach(idxList => {
          if (!idxList.length) return;
          const pixels = idxList.map(i => {
            const { x, y } = lesionCoords[i];
            return getPixelColor(x, y, imageData);
          });
          pixels.sort(fn);
          if (isReversed) pixels.reverse();
          idxList.forEach((origIdx, k) => { result[origIdx] = pixels[k]; });
        });
        for (let i = 0; i < N; i++) {
          if (!result[i]) result[i] = getPixelColor(lesionCoords[i].x, lesionCoords[i].y, imageData);
        }
        return result;
      }
    };
    effects.push(RadialSort);

    // 8. Liquefaction
    const Liquefaction = {
      name: "Liquefaction",
      showOptions: false,
      apply(lesionCoords, imageData) {
        if (!lesionCoords.length) return [];
        const N = lesionCoords.length;
        const radius = Math.min(100, Math.max(8, Math.floor(N * 0.12)));
        return lesionCoords.map((_, i) => {
          const offset = Math.floor((rng() * 2 - 1) * radius);
          const j = Math.max(0, Math.min(N - 1, i + offset));
          const { x, y } = lesionCoords[j];
          return getPixelColor(x, y, imageData);
        });
      }
    };
    effects.push(Liquefaction);

    // 9. Crystalline Fault
    const CrystallineFault = {
      name: "Crystalline Fault",
      showOptions: true,
      _centers: null,
      _lastN: 0,
      onLesionStart() { this._centers = null; this._lastN = 0; },
      apply(lesionCoords, imageData, options = {}) {
        if (!lesionCoords.length) return [];
        const { sortCriteria = "brightness", isReversed = false } = options;
        const N = lesionCoords.length;
        const N_CELLS = Math.max(4, Math.min(22, Math.floor(Math.sqrt(N / 9))));

        if (!this._centers || this._centers.length !== N_CELLS || N > this._lastN * 1.35) {
          this._centers = [];
          this._centers.push(lesionCoords[Math.floor(rng() * N)]);
          while (this._centers.length < N_CELLS) {
            let bestIdx = 0;
            let bestDist = -Infinity;
            const sampleSize = Math.min(N, 220);
            for (let s = 0; s < sampleSize; s++) {
              const c = lesionCoords[Math.floor(rng() * N)];
              let minD = Infinity;
              for (const ctr of this._centers) {
                const d = (c.x - ctr.x) ** 2 + (c.y - ctr.y) ** 2;
                if (d < minD) minD = d;
              }
              if (minD > bestDist) {
                bestDist = minD;
                bestIdx = Math.floor(rng() * N);
              }
            }
            this._centers.push(lesionCoords[bestIdx]);
          }
          this._lastN = N;
        }

        const cells = Array.from({ length: N_CELLS }, () => []);
        const ctrs = this._centers;
        lesionCoords.forEach((c, i) => {
          let best = 0;
          let bestD = Infinity;
          for (let ci = 0; ci < N_CELLS; ci++) {
            const d = (c.x - ctrs[ci].x) ** 2 + (c.y - ctrs[ci].y) ** 2;
            if (d < bestD) { bestD = d; best = ci; }
          }
          cells[best].push(i);
        });

        const fn = getSortFunction(sortCriteria);
        const result = new Array(N);
        cells.forEach(idxList => {
          if (!idxList.length) return;
          const pixels = idxList.map(i => {
            const { x, y } = lesionCoords[i];
            return getPixelColor(x, y, imageData);
          });
          pixels.sort(fn);
          if (isReversed) pixels.reverse();
          idxList.forEach((origIdx, k) => { result[origIdx] = pixels[k]; });
        });
        return result;
      }
    };
    effects.push(CrystallineFault);

    // 10. Necrotic Inversion
    const NecroticInversion = {
      name: "Necrotic Inversion",
      showOptions: false,
      apply(lesionCoords, imageData) {
        return lesionCoords.map(({ x, y }) => {
          const { r, g, b } = getPixelColor(x, y, imageData);
          const ir = 255 - r, ig = 255 - g, ib = 255 - b;
          return {
            r: Math.min(255, Math.round(ir * 0.72 + 42)),
            g: Math.min(255, Math.round(ig * 0.88 + 18)),
            b: Math.min(255, Math.round(ib * 0.55 + 8))
          };
        });
      }
    };
    effects.push(NecroticInversion);

    // 11. Lying Comparator
    const LyingComparator = {
      name: "Lying Comparator",
      showOptions: true,
      apply(lesionCoords, imageData, options = {}) {
        const { sortCriteria = "brightness", isReversed = false } = options;
        const pixels = lesionCoords.map(coord => {
          const c = getPixelColor(coord.x, coord.y, imageData);
          return { r: c.r, g: c.g, b: c.b };
        });
        const baseCmp = getSortFunction(sortCriteria);
        const noisyCmp = (a, b) => {
          const res = baseCmp(a, b);
          return rng() < 0.15 ? -res : res;
        };
        pixels.sort(noisyCmp);
        if (isReversed) pixels.reverse();
        return pixels;
      }
    };
    effects.push(LyingComparator);

    // 12. Aborted Sort
    const AbortedSort = {
      name: "Aborted Sort",
      showOptions: true,
      apply(lesionCoords, imageData, options = {}) {
        const { sortCriteria = "brightness", isReversed = false } = options;
        const pixels = lesionCoords.map(coord => {
          const c = getPixelColor(coord.x, coord.y, imageData);
          return { r: c.r, g: c.g, b: c.b };
        });
        const cmp = getSortFunction(sortCriteria);
        const maxPasses = Math.min(12, Math.floor(Math.sqrt(pixels.length)));
        for (let pass = 0; pass < maxPasses; pass++) {
          const start = pass % 2;
          for (let i = start; i < pixels.length - 1; i += 2) {
            const diff = cmp(pixels[i], pixels[i + 1]);
            const shouldSwap = isReversed ? diff < 0 : diff > 0;
            if (shouldSwap) {
              const temp = pixels[i];
              pixels[i] = pixels[i + 1];
              pixels[i + 1] = temp;
            }
          }
        }
        return pixels;
      }
    };
    effects.push(AbortedSort);

    // 13. Transplant
    const Transplant = {
      name: "Transplant",
      showOptions: false,
      requiresDonor: true,
      apply(lesionCoords, imageData, options = {}) {
        const { donorImageData } = options;
        return lesionCoords.map(coord => {
          if (donorImageData && coord.x < donorImageData.width && coord.y < donorImageData.height) {
            return getPixelColor(coord.x, coord.y, donorImageData);
          }
          return getPixelColor(coord.x, coord.y, imageData);
        });
      }
    };
    effects.push(Transplant);

    // 14. Cross-Body Sort
    const CrossBodySort = {
      name: "Cross-Body Sort",
      showOptions: true,
      requiresDonor: true,
      apply(lesionCoords, imageData, options = {}) {
        const { sortCriteria = "brightness", isReversed = false, donorImageData } = options;
        const fn = getSortFunction(sortCriteria);
        const pool = [];
        lesionCoords.forEach(coord => {
          pool.push(getPixelColor(coord.x, coord.y, imageData));
          if (donorImageData && coord.x < donorImageData.width && coord.y < donorImageData.height) {
            pool.push(getPixelColor(coord.x, coord.y, donorImageData));
          }
        });
        pool.sort(fn);
        if (isReversed) pool.reverse();
        const result = [];
        const step = pool.length / lesionCoords.length;
        for (let i = 0; i < lesionCoords.length; i++) {
          const idx = Math.min(pool.length - 1, Math.floor(i * step));
          result.push(pool[idx]);
        }
        return result;
      }
    };
    effects.push(CrossBodySort);

    // 15. Bleed Drip
    const BleedDrip = {
      name: "Bleed Drip",
      showOptions: false,
      apply(lesionCoords, imageData) {
        const coords = [];
        const colors = [];
        lesionCoords.forEach(c => {
          coords.push({ x: c.x, y: c.y });
          colors.push(getPixelColor(c.x, c.y, imageData));
          if (rng() < 0.22) {
            const dripLen = Math.floor(rng() * 12) + 4;
            const col = getPixelColor(c.x, c.y, imageData);
            for (let d = 1; d <= dripLen; d++) {
              const ny = c.y + d;
              if (ny < imageData.height) {
                coords.push({ x: c.x, y: ny });
                const factor = 1.0 - (d / dripLen);
                colors.push({
                  r: Math.round(col.r * factor),
                  g: Math.round(col.g * factor),
                  b: Math.round(col.b * factor)
                });
              }
            }
          }
        });
        return { coords, colors };
      }
    };
    effects.push(BleedDrip);

    // 16. Scanline Tear
    const ScanlineTear = {
      name: "Scanline Tear",
      showOptions: false,
      apply(lesionCoords, imageData) {
        const coords = [];
        const colors = [];
        const rowMap = new Map();
        lesionCoords.forEach(c => {
          if (!rowMap.has(c.y)) rowMap.set(c.y, []);
          rowMap.get(c.y).push(c);
        });
        rowMap.forEach((coordsInRow, y) => {
          let totalBright = 0;
          coordsInRow.forEach(c => {
            const col = getPixelColor(c.x, c.y, imageData);
            totalBright += getBrightness(col.r, col.g, col.b);
          });
          const avgBright = coordsInRow.length > 0 ? (totalBright / coordsInRow.length) : 0;
          const shift = Math.round(((avgBright / 255) - 0.5) * 50);
          coordsInRow.forEach(c => {
            const nx = c.x + shift;
            if (nx >= 0 && nx < imageData.width) {
              coords.push({ x: nx, y: c.y });
              colors.push(getPixelColor(c.x, c.y, imageData));
            }
          });
        });
        return { coords, colors };
      }
    };
    effects.push(ScanlineTear);

    // 17. Mutating Strain
    const MutatingStrain = {
      name: "Mutating Strain",
      showOptions: false,
      apply(lesionCoords, imageData) {
        if (!lesionCoords.length) return [];
        const N = lesionCoords.length;
        const criteriaList = ["hue", "saturation", "brightness", "red", "blue"];
        const bandSize = Math.ceil(N / 4);
        const result = new Array(N);
        for (let b = 0; b < 4; b++) {
          const start = b * bandSize;
          const end = Math.min(N, (b + 1) * bandSize);
          if (start >= N) break;
          const criteria = criteriaList[b % criteriaList.length];
          const fn = getSortFunction(criteria);
          const subCoords = lesionCoords.slice(start, end);
          const pixels = subCoords.map(c => getPixelColor(c.x, c.y, imageData));
          pixels.sort(fn);
          for (let k = 0; k < pixels.length; k++) {
            result[start + k] = pixels[k];
          }
        }
        return result;
      }
    };
    effects.push(MutatingStrain);

    // 18. Pixel Necrosis
    const PixelNecrosis = {
      name: "Pixel Necrosis",
      showOptions: false,
      apply(lesionCoords, imageData) {
        if (!lesionCoords.length) return [];
        const maxAge = lesionCoords[lesionCoords.length - 1].age || 1;
        return lesionCoords.map(c => {
          const col = getPixelColor(c.x, c.y, imageData);
          const ageRatio = Math.min(1, ((maxAge - (c.age || 0)) / Math.max(1, maxAge)));
          const decay = 1.0 - 0.78 * ageRatio;
          return {
            r: Math.round(col.r * decay),
            g: Math.round(col.g * decay * 0.85),
            b: Math.round(col.b * decay * 0.72)
          };
        });
      }
    };
    effects.push(PixelNecrosis);

    // 19. Pulse
    const Pulse = {
      name: "Pulse",
      showOptions: true,
      apply(lesionCoords, imageData, options = {}) {
        if (!lesionCoords.length) return [];
        const { sortCriteria = "brightness" } = options;
        const fn = getSortFunction(sortCriteria);
        const pixels = lesionCoords.map(c => {
          const col = getPixelColor(c.x, c.y, imageData);
          const wave = Math.sin((c.age || 0) * 0.22);
          const mult = 1.0 + 0.35 * wave;
          return {
            r: Math.min(255, Math.max(0, Math.round(col.r * mult))),
            g: Math.min(255, Math.max(0, Math.round(col.g * mult))),
            b: Math.min(255, Math.max(0, Math.round(col.b * mult)))
          };
        });
        pixels.sort(fn);
        return pixels;
      }
    };
    effects.push(Pulse);

    return effects;
  }

  // ── Session Runner ─────────────────────────────────────────────────────────
  class LesionSession {
    constructor(config) {
      const {
        imageData,
        donorImageData = null,
        growth = "Lichen",
        effect = "Gradient Sort",
        seed = { x: 0, y: 0 },
        threshold = 30,
        random = Math.random
      } = config;

      this.imageData = imageData;
      this.donorImageData = donorImageData;
      this.random = typeof random === "number" ? mulberry32(random) : random;
      this.growths = createGrowths(this.random);
      this.effects = createEffects(this.random);

      this.growth = typeof growth === "string" ? this.growths.find(g => g.name === growth) : growth;
      this.effect = typeof effect === "string" ? this.effects.find(e => e.name === effect) : effect;
      if (!this.growth) throw new Error(`Unknown growth cartridge: ${growth}`);
      if (!this.effect) throw new Error(`Unknown effect cartridge: ${effect}`);

      this.seed = {
        x: Math.max(0, Math.min(imageData.width - 1, Math.round(seed.x))),
        y: Math.max(0, Math.min(imageData.height - 1, Math.round(seed.y)))
      };
      this.threshold = threshold;
      this.seedColor = getPixelColor(this.seed.x, this.seed.y, this.imageData);

      if (this.effect.onLesionStart) this.effect.onLesionStart();
      this.growth.init(this.seed.x, this.seed.y, this.imageData, this.seedColor, this.threshold, this.donorImageData);

      this.lesionCoords = [];
      this.stepCount = 0;
      this.isDone = false;
    }

    step(batchSize = 50, options = {}) {
      if (this.isDone) return { newCoords: [], isDone: true, drawCoords: this.lesionCoords, drawPixels: [] };
      this.stepCount++;
      const { xBias = 0, yBias = 0, sortCriteria = "brightness", isReversed = false } = options;

      const growthResult = this.growth.step(batchSize, { xBias, yBias });
      const agedCoords = growthResult.newCoords.map(c => ({ x: c.x, y: c.y, age: this.stepCount }));
      this.lesionCoords.push(...agedCoords);

      const effectOpts = {
        sortCriteria,
        isReversed,
        donorImageData: this.donorImageData
      };
      const processedPixels = this.effect.apply(this.lesionCoords, this.imageData, effectOpts);

      let drawCoords = this.lesionCoords;
      let drawPixels = processedPixels;
      if (processedPixels && !Array.isArray(processedPixels) && processedPixels.coords && processedPixels.colors) {
        drawCoords = processedPixels.coords;
        drawPixels = processedPixels.colors;
      }

      this.isDone = Boolean(growthResult.isDone);
      return {
        newCoords: growthResult.newCoords,
        isDone: this.isDone,
        drawCoords,
        drawPixels
      };
    }

    run(options = {}) {
      const { maxSteps = 200, batchSize = 50, ...stepOpts } = options;
      let lastResult = null;
      while (!this.isDone && this.stepCount < maxSteps) {
        lastResult = this.step(batchSize, stepOpts);
      }
      return {
        stepCount: this.stepCount,
        isDone: this.isDone,
        lesionCoords: this.lesionCoords,
        drawCoords: lastResult?.drawCoords || this.lesionCoords,
        drawPixels: lastResult?.drawPixels || []
      };
    }

    bake(targetImageData, options = {}) {
      const target = targetImageData || this.imageData;
      const { sortCriteria = "brightness", isReversed = false } = options;
      const effectOpts = { sortCriteria, isReversed, donorImageData: this.donorImageData };
      const processed = this.effect.apply(this.lesionCoords, this.imageData, effectOpts);

      let coords = this.lesionCoords;
      let pixels = processed;
      if (processed && !Array.isArray(processed) && processed.coords && processed.colors) {
        coords = processed.coords;
        pixels = processed.colors;
      }

      const W = target.width;
      const H = target.height;
      for (let i = 0; i < coords.length; i++) {
        const c = coords[i];
        if (c.x >= 0 && c.x < W && c.y >= 0 && c.y < H) {
          const idx = (c.y * W + c.x) * 4;
          target.data[idx] = pixels[i].r;
          target.data[idx + 1] = pixels[i].g;
          target.data[idx + 2] = pixels[i].b;
          target.data[idx + 3] = 255;
        }
      }
      return target;
    }
  }

  // Pre-instantiated default sets using Math.random for backward compatibility
  const availableGrowths = createGrowths(Math.random);
  const availableEffects = createEffects(Math.random);

  return {
    mulberry32,
    getPixelColor,
    colorDistance,
    getBrightness,
    rgbToHsl,
    getHue,
    getSaturation,
    getSortFunction,
    createGrowths,
    createEffects,
    availableGrowths,
    availableEffects,
    LesionSession,
    createSession: config => new LesionSession(config)
  };
});
