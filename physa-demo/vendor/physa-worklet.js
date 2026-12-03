// vendored: xyhtamura.github.io/physa/index.html @ 46d43cb sha256 c1737a83bc612c260572570cf3d087b080454a24ad1699cc8f9f49cef7d28686
// Do not edit. Refresh with mitportfolio/scripts/vendor_demo_engines.py.
// The senescence half-life is derived below for a charge that sits still. The
// charge does not sit still: it sweeps a wide stretch of the domain, so the
// deposit reaching any one bin is diluted by roughly the ratio of the swept width
// to the width of the deposit kernel. Measured at 42x for the default curve and
// drive (HP, mu = 1e6, 110 Hz, amplitude 1) by test.html, which is why the quoted
// half-life is nominal rather than exact: a wider sweep spreads the wear further
// and takes longer.
const SWEEP_DILUTION = 42;

class PhysaProc extends AudioWorkletProcessor {
  constructor(options){
    super();
    this.MAXN=8; this.N=1;
    this.q=new Float64Array(this.MAXN);
    this.D=new Float64Array(this.MAXN).fill(1);
    this.muK=new Float64Array(this.MAXN).fill(1e6);
    this.phase=0; this.env=0; this.gate=0;
    this.lut=new Float32Array(1024).fill(1200);
    this.wear=new Float32Array(1024);
    this.flat=1200;
    this.mu=1e6; this.tau=2; this.edge=0;
    this.spread=0; this.rein=0; this.tauD=0.35;
    this.capF=0; this.thalf=0; this.senes=0;
    this.freq=110; this.freqT=110; this.lf=Math.log(110); this.glide=0; this.vel=1;
    this.amp=1; this.OS=8; this.tick=0; this.Rref=1200;
    this.dcx=0; this.dcy=0; this.ms=1e-4; this.g=1; this.auto=1; this.peak=0;
    this.age=0;

    // ---- voice path -------------------------------------------------------
    // The input processed by the same substrate: a filterbank in front of one
    // element per band. It needs the bank rather than a single element because
    // q integrates current, so the charge sees the drive with a 1/f weight and a
    // voice's formant energy is invisible to it - measured at +-0.044 of the
    // domain at amplitude 1, against -0.686..0.937 for the sine the page is
    // calibrated on. Scaling mu with band centre is the compensation.
    this.MAXB=12; this.NB=8;
    this.vOn=0; this.vGain=1; this.vMix=1; this.vOut=1; this.vTilt=1;
    this.vLo=110; this.vHi=7000;
    this.vq=new Float64Array(this.MAXB);
    this.vD=new Float64Array(this.MAXB).fill(1);
    this.vmu=new Float64Array(this.MAXB);
    this.bb0=new Float64Array(this.MAXB); this.bb2=new Float64Array(this.MAXB);
    this.ba1=new Float64Array(this.MAXB); this.ba2=new Float64Array(this.MAXB);
    this.bx1=new Float64Array(this.MAXB); this.bx2=new Float64Array(this.MAXB);
    this.by1=new Float64Array(this.MAXB); this.by2=new Float64Array(this.MAXB);
    this.bnd=new Float64Array(this.MAXB);   // this sample's band split
    this.vpb=new Float64Array(this.MAXB);   // previous band sample, for interpolation
    this.vcp=new Float64Array(this.MAXB);   // previous v, for the mould's dv/dt
    this.vlev=new Float64Array(this.MAXB);  // per-band level, smoothed
    this.vwr=new Float64Array(this.MAXB);   // wear this band has deposited
    this.vqlo=new Float64Array(this.MAXB); this.vqhi=new Float64Array(this.MAXB);
    this.vdcx=0; this.vdcy=0; this.vox=0; this.voy=0; this.bnorm=1; this.vmk=1;
    this.vcur=new Float64Array(this.MAXB);  // per-band current, smoothed
    this.vca=new Float64Array(this.MAXB);   // and its per-sample accumulator
    this.vcc=0;                             // the mould's share, summed over bands
    // The (v, i) trail. The synth path samples its loop onto a phase grid, which
    // makes it one cycle at any pitch; an input has no phase and no cycle, so this
    // is a plain sliding window instead - which is what an oscilloscope in X-Y
    // mode actually shows for an aperiodic drive.
    //
    // It is ONE band's own voltage against its own current, and it has to be.
    // Plotting the bank's input against the bank's total current measures the
    // filterbank as well as the elements, and a bandpass on its own reads as
    // memory: a plain resistor behind one came out at 36.6% memoryless and 33.5%
    // opening, where the element itself has neither.
    this.TL=768; this.TDEC=2; this.tdec=0; this.tw=0; this.tband=0;
    this.tv=new Float32Array(this.TL); this.ti=new Float32Array(this.TL);
    this.setBands();
    // one drive cycle of (v, i) for the hysteresis loop, captured pre-AGC so the
    // curve shows the element rather than the gain stage
    this.LOOP=256; this.lv=new Float32Array(this.LOOP); this.li=new Float32Array(this.LOOP);
    this.lph=new Float32Array(this.LOOP);
    for(let i=0;i<this.LOOP;i++) this.lph[i]=i/this.LOOP;
    this.port.onmessage = e => { this.take(e.data); };
    // Initial state via processorOptions. Port messages are not reliably delivered
    // before the first process() call in an OfflineAudioContext, so anything that
    // must be set up front comes through here instead.
    const o=(options&&options.processorOptions)||null;
    if(o) this.take(o);
  }

  take(d){
    if(d.lut){
      this.lut=d.lut;
      // Fixed reference resistance for output scaling. It MUST be constant:
      // scaling by the instantaneous M(q) would give i*M(q) = v exactly and cancel
      // the element out, leaving the bare drive sine. Use the MINIMUM of M, not the
      // mean: output is v*Rref/M(q), so a mean reference lets the gain reach
      // mean/min - 40x on the HP curve - and clip hard at full wear.
      let lo=Infinity, sum=0;
      for(let i=0;i<d.lut.length;i++){ if(d.lut[i]<lo) lo=d.lut[i]; sum+=d.lut[i]; }
      this.Rref=lo; this.flat=sum/d.lut.length;
      // Makeup for the voice path. Its gain is Rref/M(q), which averages
      // Rref/flat - about 1/40 on the HP curve - so without this the wet signal
      // arrives 32 dB under the dry one and Mix is not a crossfade. The synth
      // path solves the same problem with the AGC, which the voice path must not
      // have: run over an input, a level detector flattens the drive axis the
      // whole effect is played on. A constant M(q) makes this exactly 1, so a
      // plain resistor passes the input through at its own level.
      this.vmk = this.flat/this.Rref;
      this.recalcSen();
    }
    if(d.mu!==undefined){ this.mu=d.mu; this.setColony(); this.setBands(); }
    if(d.tau!==undefined) this.tau=d.tau;
    if(d.edge!==undefined) this.edge=d.edge;
    if(d.amp!==undefined) this.amp=d.amp;
    if(d.auto!==undefined) this.auto=d.auto;
    if(d.capF!==undefined) this.capF=d.capF;
    if(d.rein!==undefined) this.rein=d.rein;
    if(d.thalf!==undefined){ this.thalf=d.thalf; this.recalcSen(); }
    if(d.N!==undefined){
      const old=this.N; this.N=d.N;
      for(let e=old;e<this.N;e++){ this.q[e]=0; this.D[e]=1; }
      this.setColony();
    }
    if(d.spread!==undefined){ this.spread=d.spread; this.setColony(); }
    if(d.fresh){ this.wear.fill(0); this.age=0; }
    if(d.glide!==undefined) this.glide=d.glide;
    if(d.vel!==undefined) this.vel=d.vel;
    if(d.noteOn!==undefined){
      this.freqT=d.noteOn;
      // Glide is between notes, not out of silence: a note struck from rest starts
      // at its own pitch. Starting every note from the last one's frequency would
      // put a portamento on the first note of every phrase.
      if(!this.gate || this.glide<=0){ this.freq=this.freqT; this.lf=Math.log(this.freqT); }
      this.gate=1;
    }
    if(d.noteOff!==undefined) this.gate=0;
    if(d.vOn!==undefined) this.vOn=d.vOn;
    if(d.vGain!==undefined) this.vGain=d.vGain;
    if(d.vMix!==undefined) this.vMix=d.vMix;
    if(d.vOut!==undefined) this.vOut=d.vOut;
    if(d.NB!==undefined){
      const old=this.NB; this.NB=d.NB;
      for(let b=old;b<this.NB;b++){ this.vq[b]=0; this.vD[b]=1; this.vwr[b]=0; }
      this.setBands();
    }
    if(d.vTilt!==undefined){ this.vTilt=d.vTilt; this.setBands(); }
    if(d.vLo!==undefined){ this.vLo=d.vLo; this.setBands(); }
    if(d.vHi!==undefined){ this.vHi=d.vHi; this.setBands(); }
    if(d.fresh) this.vwr.fill(0);
    if(d.tband!==undefined && d.tband!==this.tband){
      // a trail that mixed two bands would be neither
      this.tband=d.tband; this.tv.fill(0); this.ti.fill(0); this.tw=0;
    }
  }

  // Constant-Q bandpasses, log-spaced. Q follows the spacing, so the crossings
  // stay in the same place at any band count: 1.58 dB of ripple in the summed
  // response and 6.1 dB of isolation, measured offline at eight bands over
  // 110-7000 Hz. Isolation is what matters here - it is what makes the per-band
  // mu compensation mean anything - and the ripple only has to stay under the
  // threshold where a bank reads as a comb.
  setBands(){
    const NB=this.NB, sr=sampleRate;
    const oct=Math.log2(this.vHi/this.vLo)/Math.max(1,NB-1);
    const Q=1.2/oct;
    for(let b=0;b<NB;b++){
      const fc=this.vLo*Math.pow(2, oct*b);
      const w=2*Math.PI*fc/sr, al=Math.sin(w)/(2*Q), c=Math.cos(w), a0=1+al;
      this.bb0[b]=al/a0; this.bb2[b]=-al/a0; this.ba1[b]=-2*c/a0; this.ba2[b]=(1-al)/a0;
      // mu scales with band centre. Without it every band above the lowest sits
      // at +-0.04 of the domain and behaves as a linear resistor. Tilt at 0
      // removes the compensation, which leaves a bass-only effect on purpose.
      this.vmu[b]=this.mu*(1 + this.vTilt*(0.5*fc/this.vLo - 1));
    }
    // Overlapping bands sum to more than unity, and by how much depends on the
    // band count, so evaluate the summed transfer function rather than carrying
    // a tuned constant that would silently be wrong at every other setting.
    let acc=0;
    for(let p=0;p<25;p++){
      const f=this.vLo*Math.pow(this.vHi/this.vLo, p/24);
      const w=2*Math.PI*f/sr, cw=Math.cos(w), sw=Math.sin(w);
      const c2=Math.cos(2*w), s2=Math.sin(2*w);
      let re=0, im=0;
      for(let b=0;b<NB;b++){
        const nr=this.bb0[b]+this.bb2[b]*c2, ni=-this.bb2[b]*s2;
        const dr=1+this.ba1[b]*cw+this.ba2[b]*c2, di=-(this.ba1[b]*sw+this.ba2[b]*s2);
        const dd=dr*dr+di*di;
        re+=(nr*dr+ni*di)/dd; im+=(ni*dr-nr*di)/dd;
      }
      acc+=Math.hypot(re,im);
    }
    this.bnorm = acc>0 ? 25/acc : 1;
  }

  setColony(){
    const N=this.N;
    for(let e=0;e<N;e++){
      const t = N>1 ? (e/(N-1)-0.5) : 0;
      this.muK[e]=this.mu*Math.pow(10, this.spread*t);
    }
  }

  // thalf is the half-life of the wear at amplitude 1, quoted where the charge
  // dwells. dw/dt = senes*p*(1-w) with p = |v*i|; at amplitude 1 on a curve of
  // mean resistance flat, the cycle-average of p is 0.5/flat, so senes must be
  // 2*flat*ln2/thalf for w to reach 0.5 at t = thalf.
  recalcSen(){
    this.senes = this.thalf>0
      ? SWEEP_DILUTION*2*this.flat*Math.LN2/this.thalf : 0;
  }

  M(q){
    const L=this.lut, W=this.wear, n=L.length;
    let u=(q+1)*0.5;
    if(this.edge){ u=u-Math.floor(u); }    // wrap
    else { u = u<0?0 : u>1?1 : u; }        // clamp
    const x=u*(n-1), i=Math.floor(x), f=x-i, j=i+1<n?i+1:n-1;
    const a=L[i]+(L[j]-L[i])*f;
    const w=W[i]+(W[j]-W[i])*f;
    const m = w>0 ? a+(this.flat-a)*w : a;
    return m<20?20:m;                      // keep the current finite
  }

  // Abrasion. Deposited over a few bins so the wear map stays smooth; the kernel
  // peaks at 1 rather than summing to 1, so a stationary charge wears its own bin
  // at exactly the quoted rate.
  deposit(q, amt){
    const W=this.wear, n=W.length, R=6;
    let u=(q+1)*0.5;
    if(this.edge){ u=u-Math.floor(u); } else { u = u<0?0 : u>1?1 : u; }
    const c=Math.round(u*(n-1));
    for(let d=-R;d<=R;d++){
      let i=c+d;
      if(this.edge){ i=((i%n)+n)%n; } else if(i<0||i>=n) continue;
      const a=amt*(1-Math.abs(d)/(R+1));
      W[i]+=a*(1-W[i]);
      if(W[i]>1) W[i]=1;
    }
  }

  process(inputs, outputs){
    const out=outputs[0][0], sr=sampleRate, OS=this.OS, N=this.N;
    // An input is present only once something is connected to it; until then
    // inputs[0] is an empty array, so the voice path stays off and the output
    // is bit-for-bit what it was before this path existed.
    const vin = inputs[0] && inputs[0][0];
    const vOn = this.vOn && vin ? 1 : 0, NB=this.NB;
    if(this.glide>0 && this.freq!==this.freqT){
      const c=Math.exp(-out.length/(this.glide*sr));
      const lt=Math.log(this.freqT);
      this.lf = lt + (this.lf-lt)*c;
      this.freq = Math.exp(this.lf);
      if(Math.abs(this.lf-lt) < 1e-4){ this.freq=this.freqT; this.lf=lt; }
    }
    const dt=1/(sr*OS), om=2*Math.PI*this.freq;
    const relax = this.tau>0 ? 1/this.tau : 0;
    const aC=Math.exp(-1/(0.004*sr)), rC=Math.exp(-1/(0.25*sr));
    const dD=dt/this.tauD;
    const Dlo=1-0.85*this.rein, Dhi=1+3*this.rein;
    const iRef=1/this.flat, capOn=this.capF>0, reinOn=this.rein>0;
    const senOn=this.senes>0, vDry=1-this.vMix, vWet=this.vMix*this.vOut*this.vmk;
    for(let s=0;s<out.length;s++){
      this.env = this.gate ? 1+(this.env-1)*aC : this.env*rC;
      let acc=0, wsum=0, vLast=0, iLast=0;
      for(let k=0;k<OS;k++){
        this.phase += om*dt;
        if(this.phase>2*Math.PI) this.phase-=2*Math.PI;
        const drv=this.amp*this.vel*this.env;
        const v=drv*Math.sin(this.phase);
        let isum=0;
        for(let e=0;e<N;e++){
          const m=this.M(this.q[e]);
          const ie=v*this.D[e]/m;
          this.q[e] += (this.muK[e]*ie - this.q[e]*relax)*dt;
          if(!this.edge){ if(this.q[e]<-1)this.q[e]=-1; else if(this.q[e]>1)this.q[e]=1; }
          if(reinOn){
            // Tero's tube law: conductance climbs with the current the tube carries
            // and relaxes otherwise. Saturating, so the positive feedback is bounded.
            const t=Math.abs(ie)/iRef;
            this.D[e] += (Dlo+(Dhi-Dlo)*(t/(1+t))-this.D[e])*dD;
          }
          isum+=ie;
        }
        isum/=N;
        // The mould branch. A capacitance in parallel carries current and holds no
        // state at all, so it contributes pure quadrature at the fundamental: the
        // loop opens into an ellipse and nothing appears above the fundamental.
        const ic = capOn ? this.capF*drv*om*Math.cos(this.phase) : 0;
        const itot=isum+ic;
        // Hann-weighted average over the oversampled substeps: a cheap but real
        // decimation filter. Not a designed half-band; see the notes.
        const wt=0.5-0.5*Math.cos(2*Math.PI*(k+0.5)/OS);
        acc+=itot*this.Rref*wt; wsum+=wt;
        vLast=v; iLast=itot*this.Rref;
      }
      let y=acc/wsum;

      if(this.env>1e-4){
        this.age+=1/sr;
        if(this.senes>0){
          for(let e=0;e<N;e++){
            const me=this.M(this.q[e]);
            this.deposit(this.q[e], this.senes*vLast*vLast*this.D[e]/me/sr);
          }
        }
      }

      // sample the loop on a phase grid, so it is one cycle regardless of pitch
      const ph=this.phase/(2*Math.PI);
      const slot=Math.min(this.LOOP-1, Math.floor(ph*this.LOOP));
      // Store the sample's own phase, not the slot's nominal phase. Several samples
      // fall in one slot and the last one wins, which lands systematically near the
      // top of the slot; assuming the nominal phase therefore skews every reading by
      // about half a slot and reports memory where there is none.
      this.lv[slot]=vLast; this.li[slot]=iLast; this.lph[slot]=ph;

      // DC blocker. Asymmetric traversal of M(q) half-wave rectifies the current,
      // which puts a large offset on the output and wastes headroom. One-pole
      // highpass at ~15 Hz.
      const dc = y - this.dcx + 0.998*this.dcy;
      this.dcx = y; this.dcy = dc; y = dc;

      if(this.auto){
        // Slow AGC. Output gain is min(M)/M(q), which for a curve spanning
        // 100..8000 ohms swings 80:1 - inaudible at one end, blaring at the other.
        // The detector runs at ~80 ms so it flattens that swing without touching
        // the waveform shape inside a cycle, leaving the harmonic content (and so
        // the keyfollow and level-dependence behaviour) intact.
        const c = Math.exp(-1/(0.08*sr));
        this.ms = this.ms*c + y*y*(1-c);
        const rms = Math.sqrt(this.ms);
        let g = rms > 1e-6 ? 0.25/rms : 0;
        if(g > 200) g = 200;
        this.g = this.g*c + g*(1-c);
        y *= this.g;
      }

      // ---- voice path ------------------------------------------------------
      // Added after the AGC on purpose. The AGC exists to flatten the 80:1 swing
      // of 1/M across a held note; run over the input it would also flatten the
      // drive level, which is the axis the whole effect is played on.
      if(vOn){
        const xin=vin[s];
        // DC block the input before anything else. A glottal waveform is
        // non-negative and the charge integrates current, so an unblocked voice
        // walks q to the clamp and parks it there - measured q reaching 1.000 at
        // every input level tested, with the resulting +29 dB of top end being
        // the clamp rather than memristance.
        const xd = xin - this.vdcx + 0.998*this.vdcy;
        this.vdcx=xin; this.vdcy=xd;
        const x=xd*this.vGain;
        let cacc=0, tvv=0, tii=0;
        for(let b=0;b<NB;b++){
          const yb = this.bb0[b]*x + this.bb2[b]*this.bx2[b]
                   - this.ba1[b]*this.by1[b] - this.ba2[b]*this.by2[b];
          this.bx2[b]=this.bx1[b]; this.bx1[b]=x;
          this.by2[b]=this.by1[b]; this.by1[b]=yb;
          this.bnd[b]=yb*this.bnorm;
        }
        let wet=0, wws=0;
        for(let k=0;k<OS;k++){
          const fr=(k+0.5)/OS, wt=0.5-0.5*Math.cos(2*Math.PI*fr);
          let tot=0;
          for(let b=0;b<NB;b++){
            const v=this.vpb[b]+(this.bnd[b]-this.vpb[b])*fr;
            this.vca[b]=k?this.vca[b]:0;
            const m=this.M(this.vq[b]);
            const ie=v*this.vD[b]/m;
            this.vq[b] += (this.vmu[b]*ie - this.vq[b]*relax)*dt;
            if(!this.edge){ if(this.vq[b]<-1)this.vq[b]=-1; else if(this.vq[b]>1)this.vq[b]=1; }
            if(reinOn){
              const tt=Math.abs(ie)/iRef;
              this.vD[b] += (Dlo+(Dhi-Dlo)*(tt/(1+tt))-this.vD[b])*dD;
            }
            // the mould as a real differentiator: with no single drive phase
            // there is no closed form for its quadrature
            const icb = capOn ? this.capF*(v-this.vcp[b])/dt : 0;
            this.vcp[b]=v;
            this.vca[b]+=Math.abs(ie)*this.Rref/OS;
            cacc+=Math.abs(icb)*this.Rref/OS;
            if(b===this.tband){ tvv=v; tii=(ie+icb)*this.Rref; }
            tot += (ie+icb)*this.Rref;
          }
          wet += tot*wt; wws += wt;
        }
        wet/=wws;
        // captured before the output DC blocker, so the trail shows the element
        // rather than the stage after it - the same reason the synth loop is
        // captured pre-AGC
        if((this.tdec=(this.tdec+1)%this.TDEC)===0){
          this.tv[this.tw]=tvv; this.ti[this.tw]=tii; this.tw=(this.tw+1)%this.TL;
        }
        for(let b=0;b<NB;b++) this.vcur[b] += (this.vca[b]-this.vcur[b])*0.0012;
        this.vcc += (cacc-this.vcc)*0.0012;
        for(let b=0;b<NB;b++){
          const bv=this.bnd[b];
          this.vpb[b]=bv;
          if(this.vq[b]<this.vqlo[b]) this.vqlo[b]=this.vq[b];
          if(this.vq[b]>this.vqhi[b]) this.vqhi[b]=this.vq[b];
          this.vlev[b] += (Math.abs(bv)-this.vlev[b])*0.0012;
          // One deposit per output sample per band, matching the synth path's
          // rate, so the quoted half-life means the same thing on both.
          if(senOn){
            const m=this.M(this.vq[b]);
            const amt=this.senes*bv*bv*this.vD[b]/m/sr;
            this.deposit(this.vq[b], amt);
            this.vwr[b]+=amt;
          }
        }
        if(this.env<=1e-4) this.age+=1/sr;
        // the element half-wave rectifies, so the voice path needs its own DC
        // blocker before it is mixed back against the dry signal
        const d2 = wet - this.vox + 0.998*this.voy;
        this.vox=wet; this.voy=d2;
        y += xin*vDry + d2*vWet;
      }

      // Soft limiter: identity below the threshold, smooth above it, so it does not
      // colour normal playing and only catches transients.
      const t=0.9, a=Math.abs(y);
      if(a>t) y = Math.sign(y)*(t + (1-t)*Math.tanh((a-t)/(1-t)));

      if(a>this.peak) this.peak=a;
      out[s]=y;
    }
    if((this.tick=(this.tick+1)%12)===0){
      const N=this.N;
      const qs=new Float32Array(N), ds=new Float32Array(N);
      let msum=0;
      for(let e=0;e<N;e++){ qs[e]=this.q[e]; ds[e]=this.D[e]; msum+=this.M(this.q[e]); }
      const wn=128, ws=new Float32Array(wn), step=this.wear.length/wn;
      let wsum=0;
      for(let i=0;i<wn;i++){ ws[i]=this.wear[Math.floor(i*step)]; wsum+=ws[i]; }
      let vsp=null, vlv=null, vwr=null, vdd=null, vcu=null, tv=null, ti=null;
      if(this.vOn){
        const NB=this.NB;
        vsp=new Float32Array(NB); vlv=new Float32Array(NB);
        vwr=new Float32Array(NB); vdd=new Float32Array(NB); vcu=new Float32Array(NB);
        tv=this.tv.slice(); ti=this.ti.slice();
        for(let b=0;b<NB;b++){
          vsp[b]=(this.vqhi[b]-this.vqlo[b])/2;
          vlv[b]=this.vlev[b]; vwr[b]=this.vwr[b]; vdd[b]=this.vD[b];
          vcu[b]=this.vcur[b];
          // decay the span trackers so the display follows the voice rather than
          // latching on the loudest thing said so far
          this.vqlo[b]*=0.72; this.vqhi[b]*=0.72;
        }
      }
      this.port.postMessage({qs:qs, ds:ds, m:msum/N, peak:this.peak, age:this.age, f:this.freq,
                             wear:ws, wmean:wsum/wn, lv:this.lv.slice(), li:this.li.slice(),
                             lph:this.lph.slice(),
                             vsp:vsp, vlv:vlv, vwr:vwr, vdd:vdd, vcu:vcu, nb:this.NB,
                             tv:tv, ti:ti, tw:this.tw, vcc:this.vcc, vOn:this.vOn});
      this.peak=0;
    }
    return true;
  }
}
registerProcessor('physa', PhysaProc);
