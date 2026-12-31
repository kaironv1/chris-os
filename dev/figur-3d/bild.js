/* Chris OS, Figur in 3D: Bild (Bild3D). Zeichnet die Teile aus schnitt.js mit WebGL 2: Studiolicht mit weichem Schatten,
   Stoffstrukturen aus gerechneten Kacheln, Nähte aus der Nahtkarte. Gezeichnet wird nur, wenn sich etwas bewegt. */
(function (root) {
  'use strict';
  const F = root.Form3D, { clamp, mix, noise3 } = F;

  const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec2 aAt; layout(location=4) in vec4 aEx;
uniform mat4 uView, uProj, uLight; uniform vec2 uTurn;
out vec3 vPos, vNrm, vObj; out vec2 vUv, vAt; out vec4 vEx, vSh;
void main(){ vec3 p=vec3(aPos.x*uTurn.x+aPos.z*uTurn.y,aPos.y,-aPos.x*uTurn.y+aPos.z*uTurn.x); vNrm=vec3(aNrm.x*uTurn.x+aNrm.z*uTurn.y,aNrm.y,-aNrm.x*uTurn.y+aNrm.z*uTurn.x);
 vPos=p; vObj=aPos; vUv=aUv; vAt=aAt; vEx=aEx; vSh=uLight*vec4(p+vNrm*0.35,1.); gl_Position=uProj*uView*vec4(p,1.); }`;

  const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vPos, vNrm, vObj; in vec2 vUv, vAt; in vec4 vEx, vSh;
uniform vec3 uEye, uKey, uBase, uSecond, uThread; uniform float uKind, uSeam, uTile, uBump, uSheen, uGloss, uRough, uDark, uMark;
uniform sampler2D uFab, uMap; uniform sampler2DShadow uShadow; uniform float uSh;
out vec4 o;
float shadow(){ vec3 s=vSh.xyz/vSh.w*.5+.5; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.) return 1.; float t=0.; for(int i=0;i<22;i++){ float k=float(i)+.5, a=k*2.399963, q=sqrt(k/22.); t+=texture(uShadow,vec3(s.xy+vec2(cos(a),sin(a))*q*uSh,s.z-.0016)); } return t/22.; }
vec3 bump(vec3 n,float h){ vec3 dx=dFdx(vPos),dy=dFdy(vPos); float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(dy,n),r2=cross(n,dx); float d=dot(dx,r1); vec3 g=sign(d)*(hx*r1+hy*r2); return normalize(abs(d)*n-g); }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
void main(){
 vec3 n=normalize(vNrm), v=normalize(uEye-vPos); float inside=vEx.w, ao=clamp(vEx.x,0.,1.), cav=vEx.y, wear=vEx.z;
 vec3 base=lin(uBase), col=base; float h=0.; float px=length(fwidth(vUv));
 vec4 fab=texture(uFab,vUv/uTile); float rough=uRough, near=1.-smoothstep(.010,.046,px*8./uTile);
 if(uKind<.5){ col=base; }
 else if(uKind<1.5){ // Denim: Köper mit hellem Schuss, Waschung an Kanten und auf den Oberschenkeln
   float w=clamp(wear,0.,1.); vec3 pale=mix(lin(uSecond),vec3(.80,.84,.88),.25); vec3 body=mix(base,lin(uSecond),clamp(w*.60+max(-cav,0.)*.17-max(cav,0.)*.14+(fab.b-.5)*.26,0.,.85)); col=mix(body,pale,fab.r*(.16+.22*w)); h=fab.g*.035*near; }
 else if(uKind<2.5){ col=base*(1.+(fab.r-.5)*.10+(fab.b-.5)*.05); h=fab.g*.018*near; }
 else if(uKind<3.5){ col=base*(1.+(fab.r-.5)*.30+(fab.b-.5)*.16); col=mix(col,lin(uSecond),clamp(wear*.35+max(-cav,0.)*.10,0.,.5)); h=fab.g*.040*near; }
 else if(uKind<4.5){ col=base*(1.+(fab.b-.5)*.05); h=fab.g*.010; }
 else { col=base*(1.+(fab.b-.5)*.04); h=fab.g*.006; }
 if(uSeam>.5&&inside<.5){ vec4 m=texture(uMap,vAt); float d=m.r*.64, w=.062, aa=max(px*.7,.012); float line=1.-smoothstep(w-aa*.5,w+aa,d); float run=(m.g>.5?vUv.x:vUv.y)/.34; float dash=smoothstep(.0,.12,fract(run))*(1.-smoothstep(.66,.78,fract(run))); dash=mix(dash,.72,smoothstep(.10,.28,px)); float st=line*dash*step(m.r,.96); h+=(1.-smoothstep(.0,.62,d))*step(m.r,.98)*(textureLod(uFab,vec2((m.g>.5?vUv.x:vUv.y)*.045,.37),4.).b-.5)*.34;
   h+=(m.b-.5)*.42; col*=1.+(m.a-.5)*1.1; col*=1.-(.5-min(m.b,.5))*.9; col=mix(col,lin(uThread),st*.88); h+=st*.05; }
 if(inside>.5) col=mix(col,lin(uSecond),uKind>.5&&uKind<1.5?.35:.08)*.92;
 if(uKind>1.5&&uKind<2.5&&uSeam<.5) h=fab.g*.05*(1.-smoothstep(.05,.14,px)); n=bump(n,h*uBump); if(dot(n,v)<0.) n=normalize(n-v*dot(n,v)*1.02);
 float nl=dot(n,uKey), sh=shadow(); float key=clamp((nl+.22)/1.22,0.,1.); key*=mix(sh,1.,smoothstep(.0,-.25,nl)*.0); key*=key*.35+.65;
 float cavd=1.-clamp(cav,0.,1.)*.30; float a=ao*cavd;
 vec3 sky=mix(vec3(.80,.84,.92),vec3(.62,.70,.86),uDark), gr=mix(vec3(.62,.57,.50),vec3(.20,.19,.20),uDark);
 vec3 amb=mix(gr,sky,n.y*.5+.5)*mix(.47,.38,uDark)*a;
 vec3 fillD=normalize(vec3(.75,.18,.62)); float fil=clamp(dot(n,fillD)*.5+.5,0.,1.); vec3 lit=amb+vec3(1.,.965,.91)*key*sh*mix(1.02,1.06,uDark)+vec3(.72,.82,1.)*fil*fil*.20*mix(a,1.,.25);
 float nv=clamp(dot(n,v),0.,1.), fr=pow(1.-nv,5.);
 vec3 c=col*lit; c+=mix(col,vec3(1.),.22)*fr*uSheen*(.35+.65*clamp(n.y*.5+.6,0.,1.))*a*a*(.4+.6*sh);
 vec3 rimD=normalize(vec3(-.55,.45,-.75)); c+=(col*.6+.05)*pow(clamp(dot(n,rimD),0.,1.),1.5)*pow(1.-nv,1.5)*mix(.55,1.5,uDark);
 vec3 H=normalize(uKey+v); float nh=clamp(dot(n,H),0.,1.), rr=rough*rough, dd=nh*nh*(rr*rr-1.)+1., spec=rr*rr/(3.1416*dd*dd)*.25*uGloss*clamp(nl,0.,1.)*sh; c+=vec3(spec);
 vec3 R=reflect(-v,n); c+=vec3(.9,.95,1.)*smoothstep(.15,.9,R.y)*uGloss*.10*(.25+fr*3.)*a;
 c=mix(c,c*1.18+vec3(.045,.05,.06),uMark);
 c*=.94; vec3 hi=.68+.32*(1.-exp(-(c-.68)/.32)); c=mix(c,hi,step(.68,c)); o=vec4(pow(max(c,0.),vec3(1./2.2)),1.); }`;

  const DVS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uLight; uniform vec2 uTurn; void main(){ gl_Position=uLight*vec4(aPos.x*uTurn.x+aPos.z*uTurn.y,aPos.y,-aPos.x*uTurn.y+aPos.z*uTurn.x,1.); }`;
  const DFS = `#version 300 es
precision mediump float; void main(){}`;
  // Boden: weicher Schlagschatten und dunkle Stelle unter den Schuhen
  const GVS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uView,uProj,uLight; out vec3 vPos; out vec4 vSh; void main(){ vPos=aPos; vSh=uLight*vec4(aPos,1.); gl_Position=uProj*uView*vec4(aPos,1.); }`;
  const GFS = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec3 vPos; in vec4 vSh; uniform sampler2DShadow uShadow; uniform float uSh,uDark; uniform vec4 uFeet[2]; out vec4 o;
float at(float R){ vec3 s=vSh.xyz/vSh.w*.5+.5; float t=0.; for(int i=0;i<40;i++){ float k=float(i)+.5, a=k*2.399963, q=sqrt(k/40.); t+=texture(uShadow,vec3(s.xy+vec2(cos(a),sin(a))*q*R,s.z-.002)); } return 1.-t/40.; }
void main(){ float d=length(vPos.xz); float s=at(uSh*4.5)*.30; float c=0.; for(int i=0;i<2;i++){ vec2 q=vPos.xz-uFeet[i].xy; float u=dot(q,uFeet[i].zw), w=dot(q,vec2(uFeet[i].w,-uFeet[i].z)); float r=length(vec2(max(abs(u)-9.5,0.),max(abs(w)-1.6,0.))); c+=exp(-r*r/14.)*.55+exp(-r*r/110.)*.20; }
 float a=clamp(1.-(1.-s)*(1.-min(c,.8)),0.,1.)*smoothstep(95.,30.,d)*mix(.62,.9,uDark); o=vec4(vec3(0.),a); }`;
  const PFS = `#version 300 es
precision mediump float; uniform float uId; out vec4 o; void main(){ o=vec4(uId/255.,0.,0.,1.); }`;

  // ---------- Stoffkacheln: Rot Webbild, Grün Höhe, Blau Fadenspiel ----------
  function tile(kind) {
    const N = 512, D = new Uint8Array(N * N * 4), r = F.rng(kind.length * 97 + 5), per = (n, v) => { const T = Array.from({ length: n }, () => r()); return i => { const q = (i % n + n) % n; return T[q] * v; }; };
    // Kachelbares Rauschen
    const wrap = (sc, seed) => { const G = Math.max(1, Math.round(sc)), T = Array.from({ length: G * G }, () => r()); return (x, y) => { const u = x / N * G, v = y / N * G, i = Math.floor(u), j = Math.floor(v), f = t => t * t * (3 - 2 * t), a = f(u - i), b = f(v - j), g = (p, q) => T[((q % G + G) % G) * G + (p % G + G) % G]; return mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j + 1), g(i + 1, j + 1), a), b); }; };
    const big = wrap(7), mid = wrap(29), fine = wrap(190), grain = wrap(256);
    if (kind === 'denim' || kind === 'twill') {
      const TH = 96, S = N / TH, warp = per(TH, 1), weft = per(TH, 1), slub = wrap(24), R = kind === 'denim' ? 4 : 3;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = Math.floor(x / S), j = Math.floor(y / S), fx = (x / S) % 1, fy = (y / S) % 1, on = ((i - j) % R + R) % R === 0, cx = 1 - Math.abs(fx * 2 - 1), cy = 1 - Math.abs(fy * 2 - 1);
        const w = on ? Math.pow(cy, 0.6) * Math.pow(cx, 0.35) : 0, k = (y * N + x) * 4;
        D[k] = clamp((kind === 'denim' ? w * (0.75 + weft(j) * 0.4) : 0.42 + (on ? -0.2 : 0.16) * cx + warp(i) * 0.12) * 255, 0, 255);
        D[k + 1] = clamp(((on ? 0.25 + cy * 0.3 : 0.45 + Math.sqrt(cx) * 0.5) + (grain(x, y) - 0.5) * 0.25) * 255, 0, 255);
        D[k + 2] = clamp((0.5 + (warp(i) - 0.5) * 0.62 + (slub(x * 3, y) - 0.5) * 0.35 + (mid(x, y) - 0.5) * 0.3 + (big(x, y) - 0.5) * 0.35) * 255, 0, 255);
      }
    } else if (kind === 'jersey') {
      const C = 64, W = N / C, Rw = 64, H = N / Rw;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = (x / W) % 1, s = Math.abs(fx * 2 - 1), fy = ((y / H) + s * 0.55) % 1, l = Math.sin(fy * Math.PI), k = (y * N + x) * 4; D[k] = clamp((0.42 + l * 0.2 - Math.pow(s, 6) * 0.25 + (fine(x, y) - 0.5) * 0.2) * 255, 0, 255); D[k + 1] = clamp((l * 0.6 + (1 - Math.pow(s, 4)) * 0.4) * 255, 0, 255); D[k + 2] = clamp((0.5 + (mid(x, y) - 0.5) * 0.5 + (big(x, y) - 0.5) * 0.4) * 255, 0, 255); }
    } else if (kind === 'rib') {
      const C = 26, W = N / C;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = (x / W) % 1, s = 0.5 - 0.5 * Math.cos(fx * Math.PI * 2), k = (y * N + x) * 4; D[k] = clamp((0.2 + s * 0.45 + (fine(x, y) - 0.5) * 0.15) * 255, 0, 255); D[k + 1] = clamp(Math.pow(s, 0.7) * 255, 0, 255); D[k + 2] = clamp((0.5 + (mid(x, y) - 0.5) * 0.4) * 255, 0, 255); }
    } else {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4; D[k] = 128; D[k + 1] = clamp((0.5 + (fine(x, y) - 0.5) * 0.8 + (grain(x, y) - 0.5) * 0.4) * 255, 0, 255); D[k + 2] = clamp((0.5 + (mid(x, y) - 0.5) * 0.5 + (big(x, y) - 0.5) * 0.4) * 255, 0, 255); }
    }
    for (let i = 3; i < D.length; i += 4) D[i] = 255;
    return { D, N };
  }

  // ---------- Verdeckung: wie viel Himmel jeder Punkt sieht, über ein grobes Raster aller Teile ----------
  function occlude(parts) {
    const c = 1.5, x0 = -48, y0 = -1.5, z0 = -30, nx = 64, ny = 128, nz = 42, G = new Uint8Array(nx * ny * nz), at = (x, y, z) => { const i = (x - x0) / c | 0, j = (y - y0) / c | 0, k = (z - z0) / c | 0; return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k); };
    for (const p of parts) { const P = p.pos, I = p.idx; for (let i = 0; i < P.length; i += 3) { const q = at(P[i], P[i + 1], P[i + 2]); if (q >= 0) G[q] = 1; } for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3, q = at((P[a] + P[b] + P[d]) / 3, (P[a + 1] + P[b + 1] + P[d + 1]) / 3, (P[a + 2] + P[b + 2] + P[d + 2]) / 3); if (q >= 0) G[q] = 1; } }
    const K = 26, R = [2.2, 3.7, 5.4, 7.6, 10.4, 14, 19], W = [1, 0.95, 0.85, 0.7, 0.5, 0.32, 0.18], dir = []; for (let i = 0; i < K; i++) { const u = (i + 0.5) / K, w = i * 2.399963; const r = Math.sqrt(u); dir.push([r * Math.cos(w), r * Math.sin(w), Math.sqrt(1 - u)]); }
    for (const p of parts) {
      const P = p.pos, N = p.nrm, n = P.length / 3, A = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], d = N[i * 3 + 2]; const s = d >= 0 ? 1 : -1, q = -1 / (s + d), r = a * b * q, tx = 1 + s * a * a * q, ty = s * r, tz = -s * a, bx = r, by = s + b * b * q, bz = -b; let o = 0;
        for (const e of dir) { const dx = tx * e[0] + bx * e[1] + a * e[2], dy = ty * e[0] + by * e[1] + b * e[2], dz = tz * e[0] + bz * e[1] + d * e[2]; for (let k = 0; k < R.length; k++) { const Y = y + dy * R[k] + b * 0.6, g = Y < 0 ? 0 : at(x + dx * R[k] + a * 0.6, Y, z + dz * R[k] + d * 0.6); if (Y < 0 || (g >= 0 && G[g])) { o += W[k]; break; } } }
        A[i] = 1 - o / K;
      }
      // über die Dreiecke glätten
      for (let s = 0; s < 3; s++) { const S = new Float32Array(n), C = new Float32Array(n); for (let i = 0; i < p.idx.length; i += 3) { const a = p.idx[i], b = p.idx[i + 1], d = p.idx[i + 2], m = A[a] + A[b] + A[d]; S[a] += m; S[b] += m; S[d] += m; C[a] += 3; C[b] += 3; C[d] += 3; } for (let i = 0; i < n; i++) if (C[i]) A[i] = S[i] / C[i]; }
      for (let i = 0; i < n; i++) p.ex[i * 4] = Math.pow(clamp(A[i], 0, 1), 1.15);
    }
    return parts;
  }

  // ---------- Matrizen (spaltenweise) ----------
  const mul = (a, b) => { const r = new Float32Array(16); for (let c = 0; c < 4; c++) for (let q = 0; q < 4; q++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + q] * b[c * 4 + k]; r[c * 4 + q] = s; } return r; };
  const persp = (f, asp, n, fr) => { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0]); };
  const ortho = (l, r, b, t, n, f) => new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
  const norm = v => { const l = Math.hypot(...v); return v.map(k => k / l); };
  const look = (e, t) => { const z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = norm([z[2], 0, -z[0]]), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]; const d = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]); };

  const KIND = { skin: 0, denim: 1, jersey: 2, rib: 2, twill: 3, leather: 4, rubber: 5, plain: 0 };

  function create(canvas, o) {
    o = o || {};
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: !!o.keep, powerPreference: 'high-performance' }); if (!gl) return null;
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
    const main = prog(VS, FS), deep = prog(DVS, DFS), floor = prog(GVS, GFS), pickP = prog(VS, PFS);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const tex = (D, w, h, rep) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, D); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const m = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, m); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
    const tiles = {}, tileOf = k => tiles[k] || (tiles[k] = (() => { const t = (made && made[k]) || tile(k); return tex(t.D, t.N, t.N, true); })()); let made = null;
    const flat = tex(new Uint8Array([255, 0, 128, 128]), 1, 1);
    // Schattenkarte
    const SM = 2048, sTex = gl.createTexture(), sBuf = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, sTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sBuf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const KEY = norm([-0.52, 0.78, 0.62]), LV = look([KEY[0] * 260, 95 + KEY[1] * 260, KEY[2] * 260], [0, 95, 0]), light = mul(ortho(-105, 105, -115, 115, 60, 460), LV);
    const gvao = gl.createVertexArray(); gl.bindVertexArray(gvao); const gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-110, 0, -110, -110, 0, 110, 110, 0, -110, 110, 0, 110]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);

    let list = [], feet = [0, 0, 0, 1, 0, 0, 0, 1];
    const view = { yaw: 0, pitch: 0.06, zoom: 1, x: 0, y: 0, dark: 0, mark: null };
    function load(parts, info) {
      for (const p of list) { gl.deleteVertexArray(p.vao); p.bufs.forEach(b => gl.deleteBuffer(b)); }
      feet = (info && info.feet) || feet; made = (info && info.tiles) || made;
      list = parts.map(p => {
        const n = p.pos.length / 3, D = new Float32Array(n * 14); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { D[i * 14 + c] = p.pos[i * 3 + c]; D[i * 14 + 3 + c] = p.nrm[i * 3 + c]; } D[i * 14 + 6] = p.uv[i * 2]; D[i * 14 + 7] = p.uv[i * 2 + 1]; D[i * 14 + 8] = p.at[i * 2]; D[i * 14 + 9] = p.at[i * 2 + 1]; for (let c = 0; c < 4; c++) D[i * 14 + 10 + c] = p.ex[i * 4 + c]; }
        const vao = gl.createVertexArray(), a = gl.createBuffer(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, D, gl.STATIC_DRAW);
        [[3, 0], [3, 12], [2, 24], [2, 32], [4, 40]].forEach(([s, q], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 56, q); });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint32Array.from(p.idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
        return { slot: p.slot, mat: p.mat, n: p.idx.length, vao, bufs: [a, b], map: p.sheet ? tex(p.sheet.D, root.Schnitt3D.MW, root.Schnitt3D.MH) : null };
      });
    }
    const rgb = h => { h = String(h).replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
    function cam() {
      const w = canvas.width, h = canvas.height, asp = w / h, fov = 0.36, half = Math.tan(fov / 2), dist = Math.max(101 / half, 46 / (half * asp)) / view.zoom, ty = 92 + view.y, cp = Math.cos(view.pitch), sp = Math.sin(view.pitch), t = [view.x, ty, 0], e = [view.x, ty + dist * sp, dist * cp];
      return { V: look(e, t), Pm: persp(fov, asp, 60, dist + 260), e, dist, half };
    }
    function parts(P, pass) {
      const turn = [Math.cos(view.yaw), Math.sin(view.yaw)]; gl.uniform2fv(P.u.uTurn, turn);
      list.forEach((p, i) => {
        if (pass === 'main') {
          const m = p.mat, u = P.u; gl.uniform3fv(u.uBase, rgb(m.hex)); gl.uniform3fv(u.uSecond, rgb(m.hex2 || m.hex)); gl.uniform3fv(u.uThread, rgb(m.thread || m.hex)); gl.uniform1f(u.uKind, KIND[m.fabric] || 0); gl.uniform1f(u.uSeam, p.map ? 1 : 0); gl.uniform1f(u.uTile, m.tile || 8); gl.uniform1f(u.uBump, m.bump == null ? 1 : m.bump); gl.uniform1f(u.uSheen, m.sheen == null ? 0.25 : m.sheen); gl.uniform1f(u.uGloss, m.gloss || 0); gl.uniform1f(u.uRough, m.rough || 0.7); gl.uniform1f(u.uMark, view.mark === p.slot ? 1 : 0);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tileOf(m.fabric === 'rubber' || m.fabric === 'skin' ? 'leather' : m.fabric)); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, p.map || flat);
        }
        if (pass === 'pick') gl.uniform1f(P.u.uId, i + 1);
        gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, 0);
      });
      gl.bindVertexArray(null);
    }
    let shYaw = null;
    function draw() {
      const c = cam(); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      if (shYaw !== view.yaw || o.keep) { gl.bindFramebuffer(gl.FRAMEBUFFER, sBuf); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(deep.p); gl.uniformMatrix4fv(deep.u.uLight, false, light); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); parts(deep, 'deep'); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); shYaw = view.yaw; }
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sTex);
      // Boden zuerst, danach die Figur
      gl.useProgram(floor.p); gl.uniformMatrix4fv(floor.u.uView, false, c.V); gl.uniformMatrix4fv(floor.u.uProj, false, c.Pm); gl.uniformMatrix4fv(floor.u.uLight, false, light); gl.uniform1i(floor.u.uShadow, 2); gl.uniform1f(floor.u.uSh, 0.0032); gl.uniform1f(floor.u.uDark, view.dark);
      const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), Ft = []; for (let i = 0; i < 8; i += 4) { const [x, z, a, b] = feet.slice(i, i + 4); Ft.push(x * cy + z * sy, -x * sy + z * cy, a * cy + b * sy, -a * sy + b * cy); } gl.uniform4fv(floor.u.uFeet, Ft);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(gvao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(main.p); const u = main.u; gl.uniformMatrix4fv(u.uView, false, c.V); gl.uniformMatrix4fv(u.uProj, false, c.Pm); gl.uniformMatrix4fv(u.uLight, false, light); gl.uniform3fv(u.uEye, c.e); gl.uniform3fv(u.uKey, KEY); gl.uniform1i(u.uFab, 0); gl.uniform1i(u.uMap, 1); gl.uniform1i(u.uShadow, 2); gl.uniform1f(u.uSh, 0.0034); gl.uniform1f(u.uDark, view.dark);
      parts(main, 'main');
    }
    // Welches Teil liegt an dieser Stelle? x, y in Gerätepunkten
    let pf = null;
    function pick(x, y) {
      const w = canvas.width, h = canvas.height; if (!pf || pf.w !== w || pf.h !== h) { if (pf) { gl.deleteFramebuffer(pf.f); gl.deleteRenderbuffer(pf.c); gl.deleteRenderbuffer(pf.d); } pf = { w, h, f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() }; gl.bindRenderbuffer(gl.RENDERBUFFER, pf.c); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, pf.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, pf.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pf.c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, pf.d); }
      const c = cam(), Y = h - 1 - y; gl.bindFramebuffer(gl.FRAMEBUFFER, pf.f); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, Y, 1, 1); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(pickP.p); gl.uniformMatrix4fv(pickP.u.uView, false, c.V); gl.uniformMatrix4fv(pickP.u.uProj, false, c.Pm); parts(pickP, 'pick');
      const D = new Uint8Array(4); gl.readPixels(x, Y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, D); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return D[0] ? list[D[0] - 1].slot : null;
    }
    return { gl, view, load, draw, pick, cam, get parts() { return list; }, lost: () => gl.isContextLost() };
  }
  root.Bild3D = { create, tile, occlude };
})(typeof window !== 'undefined' ? window : globalThis);
