// vendored: gliese/app.js @ b42fc35 sha256 904180c78ff73022c27b5bc99aad5028c1a02707567cfc1933605a9a211401c2
// Do not edit. Refresh with mitportfolio/scripts/vendor_demo_engines.py.
// Presets Definition
const PRESETS = {
    earth: {
        r0: 1.0, a: 0.4, b: 1.6, C2: 1.0, C3: 1.0, peak: 2.0, refl: 0.6,
        targetFirstMs: 70.0, mix: 0.40, rays: 250, steps: 2500, dt: 0.012
    },
    gliese: {
        r0: 1.2, a: 0.3, b: 1.8, C2: 0.4, C3: 2.2, peak: 2.2, refl: 0.7,
        targetFirstMs: 90.0, mix: 0.50, rays: 300, steps: 3000, dt: 0.012
    },
    kepler: {
        r0: 0.8, a: 0.5, b: 1.2, C2: 3.5, C3: 0.6, peak: 1.8, refl: 0.85,
        targetFirstMs: 40.0, mix: 0.65, rays: 350, steps: 2000, dt: 0.010
    },
    chaotic: {
        r0: 1.0, a: 0.1, b: 2.5, C2: 1.8, C3: 1.8, peak: 3.0, refl: 0.4,
        targetFirstMs: 110.0, mix: 0.30, rays: 400, steps: 2800, dt: 0.012
    }
};

function createGlieseEngine(world, simConfig, sourcePos, recvPos, recvRadius) {
// --- Physical Functions ---
function getn2(r) {
    if (r > world.r0) {
        return world.peak - world.C2 * (r*r - world.r0*world.r0);
    } else {
        return world.peak - world.C3 * (world.r0*world.r0 - r*r);
    }
}

function getn(r) {
    return Math.sqrt(Math.max(1e-9, getn2(r)));
}

// Fibonacci sphere mapping for ray directions
function getFibonacciDirections(n) {
    const dirs = [];
    const gold = Math.PI * (1 + Math.sqrt(5));
    for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const phi = Math.acos(1 - 2 * t);
        const theta = gold * (i + 0.5);
        
        dirs.push({
            x: Math.sin(phi) * Math.cos(theta),
            y: Math.sin(phi) * Math.sin(theta),
            z: Math.cos(phi)
        });
    }
    return dirs;
}
function runVerletTrace(numRays, maxSteps, dt) {
    const N = numRays;
    const px = new Float32Array(N);
    const py = new Float32Array(N);
    const pz = new Float32Array(N);

    const vx = new Float32Array(N);
    const vy = new Float32Array(N);
    const vz = new Float32Array(N);

    const ax = new Float32Array(N);
    const ay = new Float32Array(N);
    const az = new Float32Array(N);

    const Lpath = new Float32Array(N);
    const nrefl = new Int32Array(N);
    const inside = new Uint8Array(N);

    const r_source = Math.sqrt(sourcePos.x**2 + sourcePos.y**2 + sourcePos.z**2);
    const speed = getn(r_source);
    const dirs = getFibonacciDirections(N);

    // Initialise positions and velocities
    for (let i = 0; i < N; i++) {
        px[i] = sourcePos.x;
        py[i] = sourcePos.y;
        pz[i] = sourcePos.z;

        vx[i] = dirs[i].x * speed;
        vy[i] = dirs[i].y * speed;
        vz[i] = dirs[i].z * speed;

        const r = r_source;
        const k = (r > world.r0) ? -world.C2 : world.C3;
        ax[i] = k * px[i];
        ay[i] = k * py[i];
        az[i] = k * pz[i];
    }

    // Trajectory capture (only capture 40 rays for visualization)
    const visRayCount = Math.min(N, 40);
    const visStride = 8;
    const maxVisSteps = Math.ceil(maxSteps / visStride);
    const visTraj = [];
    for (let i = 0; i < visRayCount; i++) {
        visTraj.push(new Float32Array(maxVisSteps * 3));
    }
    let visStepIdx = 0;

    // Wavefront pulse capture (captures all rays at high stride to animate expand)
    const wfRayCount = Math.min(N, 200); // max 200 points to keep canvas fast
    const wfTraj = new Float32Array(maxSteps * wfRayCount * 3);

    const taps = [];

    // Integration loop
    for (let s = 0; s < maxSteps; s++) {
        const isVisStep = (s % visStride === 0);
        const wfOffset = s * wfRayCount * 3;

        for (let i = 0; i < N; i++) {
            const old_px = px[i], old_py = py[i], old_pz = pz[i];

            // Velocity Verlet: Position update
            const vx_half = vx[i] + 0.5 * ax[i] * dt;
            const vy_half = vy[i] + 0.5 * ay[i] * dt;
            const vz_half = vz[i] + 0.5 * az[i] * dt;

            let npx = old_px + vx_half * dt;
            let npy = old_py + vy_half * dt;
            let npz = old_pz + vz_half * dt;

            // Reflect boundaries
            let nr = Math.sqrt(npx*npx + npy*npy + npz*npz);
            if (nr > world.b || nr < world.a) {
                nrefl[i]++;
                const nx = npx / nr;
                const ny = npy / nr;
                const nz = npz / nr;

                const vn = vx_half * nx + vy_half * ny + vz_half * nz;
                
                // Reflect velocity
                const rvx = vx_half - 2 * vn * nx;
                const rvy = vy_half - 2 * vn * ny;
                const rvz = vz_half - 2 * vn * nz;

                // Nudge position inside
                const tgt = Math.max(world.a + 1e-6, Math.min(world.b - 1e-6, nr));
                npx = nx * tgt;
                npy = ny * tgt;
                npz = nz * tgt;
                nr = tgt;

                vx[i] = rvx;
                vy[i] = rvy;
                vz[i] = rvz;
            } else {
                vx[i] = vx_half;
                vy[i] = vy_half;
                vz[i] = vz_half;
            }

            // New acceleration
            const nk = (nr > world.r0) ? -world.C2 : world.C3;
            const nax = nk * npx;
            const nay = nk * npy;
            const naz = nk * npz;

            // Velocity final update
            vx[i] += 0.5 * nax * dt;
            vy[i] += 0.5 * nay * dt;
            vz[i] += 0.5 * naz * dt;

            ax[i] = nax; ay[i] = nay; az[i] = naz;
            px[i] = npx; py[i] = npy; pz[i] = npz;

            // Optical path calculation
            const dx = npx - old_px;
            const dy = npy - old_py;
            const dz = npz - old_pz;
            const ds = Math.sqrt(dx*dx + dy*dy + dz*dz);
            const rmid = Math.sqrt((0.5*(npx+old_px))**2 + (0.5*(npy+old_py))**2 + (0.5*(npz+old_pz))**2);
            Lpath[i] += getn(rmid) * ds;

            // Check receiver collision
            const rx = npx - recvPos.x;
            const ry = npy - recvPos.y;
            const rz = npz - recvPos.z;
            const dist = Math.sqrt(rx*rx + ry*ry + rz*rz);
            const is_inside = dist < recvRadius;

            if (is_inside && inside[i] === 0) {
                inside[i] = 1;
                const L = Lpath[i];
                const nr_count = nrefl[i];
                const spreading = 1.0 / (1.0 + L / 2.0); // L0 = 2.0
                const gain = spreading * Math.pow(world.refl, nr_count) * (nr_count % 2 === 0 ? 1.0 : -1.0);
                taps.push({ L, gain, nr: nr_count });
            } else if (!is_inside) {
                inside[i] = 0;
            }

            // Store visual trajectory paths
            if (i < visRayCount && isVisStep) {
                const offset = visStepIdx * 3;
                visTraj[i][offset] = npx;
                visTraj[i][offset+1] = npy;
                visTraj[i][offset+2] = npz;
            }

            // Store wavefront positions
            if (i < wfRayCount) {
                const offset = wfOffset + i * 3;
                wfTraj[offset] = npx;
                wfTraj[offset+1] = npy;
                wfTraj[offset+2] = npz;
            }
        }
        if (isVisStep) {
            visStepIdx++;
        }
    }

    return {
        visTraj,
        wfTraj,
        wfRayCount,
        taps
    };
}

// Generate the Hanning window smoothed Impulse Response buffer
function buildImpulseResponse(taps, fs) {
    const targetFirstS = simConfig.targetFirstMs / 1000.0;
    const L_vals = taps.map(t => t.L);
    const minL = Math.min(...L_vals);

    const scaledTaps = taps.map(t => {
        const tSec = t.L * (targetFirstS / minL);
        return {
            delay: tSec,
            gain: t.gain
        };
    }).filter(t => t.delay <= 2.0);

    const maxDelay = Math.max(...scaledTaps.map(t => t.delay), 0.1);
    const irLength = Math.ceil((maxDelay + 0.05) * fs);
    const ir = new Float32Array(irLength);

    // 9-point Hanning window coefficients normalized (summing to 1)
    const HANN = [0.0, 0.03661165, 0.125, 0.21338835, 0.25, 0.21338835, 0.125, 0.03661165, 0.0];

    scaledTaps.forEach(t => {
        const centerIdx = Math.round(t.delay * fs);
        for (let offset = -4; offset <= 4; offset++) {
            const idx = centerIdx + offset;
            if (idx >= 0 && idx < irLength) {
                ir[idx] += t.gain * HANN[offset + 4];
            }
        }
    });

    // Normalize
    let maxVal = 1e-9;
    for (let i = 0; i < irLength; i++) {
        if (Math.abs(ir[i]) > maxVal) maxVal = Math.abs(ir[i]);
    }
    for (let i = 0; i < irLength; i++) {
        ir[i] /= maxVal;
    }

    return ir;
}

// Synth Pluck sequence dry signal
function buildDryPluckSignal(fs) {
    const dur = 3.4;
    const length = Math.round(dur * fs);
    const sig = new Float32Array(length);

    function addPluck(f0, t0) {
        const pDur = 0.9;
        const pLength = Math.round(pDur * fs);
        const startIdx = Math.round(t0 * fs);
        for (let i = 0; i < pLength; i++) {
            const t = i / fs;
            if (startIdx + i >= length) break;
            const env = Math.exp(-t * 7);
            const tone = (Math.sin(2 * Math.PI * f0 * t) + 0.4 * Math.sin(2 * Math.PI * 2 * f0 * t)) * env;
            
            let click = 0;
            if (i < 40) {
                // Hanning click burst
                click = 0.5 * (1 - Math.cos(2 * Math.PI * i / 39));
            }
            sig[startIdx + i] += 0.8 * tone + 0.5 * click;
        }
    }

    addPluck(196, 0.05);
    addPluck(262, 0.75);
    addPluck(330, 1.35);
    addPluck(262, 1.9);

    // Normalize
    let maxVal = 1e-9;
    for (let i = 0; i < length; i++) {
        if (Math.abs(sig[i]) > maxVal) maxVal = Math.abs(sig[i]);
    }
    for (let i = 0; i < length; i++) {
        sig[i] = (sig[i] / maxVal) * 0.9;
    }

    return sig;
}

// click burst impulse signal
function buildDryClickSignal(fs) {
    const dur = 1.0;
    const length = Math.round(dur * fs);
    const sig = new Float32Array(length);
    
    // Simple click burst at t=0.1
    const start = Math.round(0.1 * fs);
    for (let i = 0; i < 60; i++) {
        if (start + i < length) {
            // Hanning burst shape
            sig[start + i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / 59));
        }
    }
    return sig;
}

  return { runVerletTrace, buildImpulseResponse, buildDryPluckSignal, buildDryClickSignal };
}
