const Perlin = {
    p: new Uint8Array(512),
    init() {
        const p = new Uint8Array(256);
        for (let i = 0; i < 256; i++) p[i] = i;
        for (let i = 255; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); [p[i],p[j]]=[p[j],p[i]]; }
        this.p = new Uint8Array(512);
        for (let i = 0; i < 256; i++) this.p[i] = this.p[i+256] = p[i];
    },
    fade(t) { return t*t*t*(t*(t*6-15)+10); },
    lerp(t,a,b) { return a+t*(b-a); },
    grad(hash,x,y,z) {
        const h=hash&15, u=h<8?x:y, v=h<4?y:(h===12||h===14?x:z);
        return ((h&1)===0?u:-u)+((h&2)===0?v:-v);
    },
    noise(x,y=0,z=0) {
        const p=this.p;
        const X=Math.floor(x)&255, Y=Math.floor(y)&255, Z=Math.floor(z)&255;
        x-=Math.floor(x); y-=Math.floor(y); z-=Math.floor(z);
        const u=this.fade(x), v=this.fade(y), w=this.fade(z);
        const A=p[X]+Y, AA=p[A]+Z, AB=p[A+1]+Z, B=p[X+1]+Y, BA=p[B]+Z, BB=p[B+1]+Z;
        return this.lerp(w,
            this.lerp(v, this.lerp(u,this.grad(p[AA],x,y,z),this.grad(p[BA],x-1,y,z)),
                         this.lerp(u,this.grad(p[AB],x,y-1,z),this.grad(p[BB],x-1,y-1,z))),
            this.lerp(v, this.lerp(u,this.grad(p[AA+1],x,y,z-1),this.grad(p[BA+1],x-1,y,z-1)),
                         this.lerp(u,this.grad(p[AB+1],x,y-1,z-1),this.grad(p[BB+1],x-1,y-1,z-1))));
    }
};
Perlin.init();

