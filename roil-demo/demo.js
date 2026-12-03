if (window.parent !== window) document.documentElement.classList.add("embedded");

const get = id => document.getElementById(id);
const canvas = get('glCanvas');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function prepareFlare() {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) throw Error('WebGL unavailable');
    const program = gl.createProgram();
    for (const [type, id] of [[gl.VERTEX_SHADER,'vertex-shader'], [gl.FRAGMENT_SHADER,'fragment-shader']]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, get(id).textContent);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program,'a_position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    const uniform = name => gl.getUniformLocation(program,'u_' + name);
    const resolution = uniform('resolution'), scroll = uniform('scroll_offset'), warp = uniform('warp_amount');
    gl.uniform1f(uniform('noise_scale'), 3.2);
    gl.uniform1f(uniform('warp_speed'), .45);
    gl.uniform1f(uniform('warp_scale_var'), .38);
    gl.uniform1f(uniform('saturation'), 1);
    gl.uniform1f(uniform('stop_count'), 6);
    gl.uniform1fv(uniform('stop_pos[0]'), [0,.24,.43,.57,.72,1,1,1]);
    gl.uniform3fv(uniform('stop_col[0]'), [.09,.05,.12,.20,.12,.19,.52,.17,.13,.94,.49,.22,.94,.77,.48,.38,.53,.48,0,0,0,0,0,0]);
    return (time, energy) => {
        const w = Math.max(1,Math.round(canvas.clientWidth)), h = Math.max(1,Math.round(canvas.clientHeight));
        if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; }
        gl.viewport(0,0,w,h);
        gl.uniform2f(resolution,w,h);
        gl.uniform2f(scroll, Math.sin(time*.3)*1.6, time*.16);
        gl.uniform1f(warp,.31 + energy*.42);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
}

let draw;
try { draw = prepareFlare(); }
catch { get('status').textContent = 'Hadean Flare needs WebGL. Roil is still playable.'; }
let voice, playing = false;
function createVoice() {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter();
    const gain = ctx.createGain(), analyser = ctx.createAnalyser();
    osc.type = 'sawtooth';
    gain.gain.value = 0;
    analyser.fftSize = 1024;
    osc.connect(filter).connect(gain).connect(analyser).connect(ctx.destination);
    osc.start();
    return {ctx, osc, filter, gain, analyser, samples: new Float32Array(analyser.fftSize)};
}
get('play').onclick = async () => {
    const button = get('play');
    button.disabled = true;
    try {
        if (!voice) voice = createVoice();
        if (playing) {
            voice.gain.gain.setTargetAtTime(0,voice.ctx.currentTime,.012);
            playing = false;
            await new Promise(resolve => setTimeout(resolve,85));
            await voice.ctx.suspend();
        } else {
            await voice.ctx.resume();
            playing = true;
        }
        button.textContent = playing ? 'Stop Roil' : 'Start Roil';
    } catch { get('status').textContent = 'Audio could not start. Try starting Roil again.'; }
    finally { button.disabled = false; }
};
const pitch = get('pitch'), drift = get('drift');
pitch.oninput = () => get('hz').value = pitch.value + ' Hz';
drift.oninput = () => get('amount').value = drift.value + '%';
let previous = 0, phase = .37, fieldTime = .75, energy = 0, lastDraw = -Infinity;
function frame(now) {
    const dt = Math.min(.1,(now-previous)/1000);
    previous = now;
    let level = 0;
    if (playing) {
        const depth = drift.valueAsNumber/100;
        phase += dt*(.14+depth*1.9);
        const {ctx,osc,filter,gain,analyser,samples} = voice;
        const target = (param,value) => param.setTargetAtTime(value,ctx.currentTime,.035);
        const wander = 2*Perlin.fade((1+Perlin.noise(phase))/2)-1;
        target(osc.frequency,pitch.valueAsNumber*2**(depth*wander));
        target(filter.frequency,850*2**(depth*3*Perlin.noise(phase*.83,10)));
        target(filter.Q,1.4+depth*Perlin.noise(phase*.67,30));
        target(gain.gain,.14*(1+depth*Perlin.noise(phase*.72,20)));
        analyser.getFloatTimeDomainData(samples);
        let power = 0;
        for (const s of samples) power += s*s;
        level = Math.min(1,7*Math.sqrt(power/samples.length));
    }
    energy += (level-energy)*(1-Math.exp(-dt*8));
    if (playing || !reducedMotion.matches) fieldTime += dt*(.16+energy*1.7);
    if (draw && now-lastDraw >= 32) {
        draw(fieldTime,energy);
        lastDraw = now;
    }
    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
