/* Damengambit: im Dunkeln hängt das Brett kopfüber an der Decke und spielt die Partie weiter. → Ceiling */
import * as THREE from 'three';

const { PI, min, max, sin, cos, tan, exp, hypot } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ramp = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const glide = (t) => t * t * t * (t * (t * 6 - 15) + 10);

const OPEN = ['d4', 'd5', 'c4'];
const LINE = 'e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Bd3 dxc4 Bxc4'.split(' ');
const TURN = { n: 0.75, b: 0.75 };
const NIGHT = '#05070b';
// Zeiten in Sekunden: Brett weg, Decke da, Decke weg, Brett da. Ruhige Fassung ohne jede Bewegung.
const FULL = { dark: 1.2, lit: 2.1, fade: 10.35, back: 10.95, end: 12.1 };
const CALM = { dark: 0.8, lit: 1.6, fade: 3.7, back: 4.4, end: 5.2 };
const STOP = 0.32; // Abbruch: so lange dauert der Weg zurück
const AREA = 7.6;
const SUN = 7.3;
const REACH = 26; // halbe Kante der Schattenfläche, halbes Sichtfeld und Tiefe der Lichtkamera

/* --- Shader ---------------------------------------------------------------
   Eigene, kleine Shader statt Standardmaterial: rasch übersetzt, unabhängig von Belichtung und Schattenkarte des Renderers.
   Die Decke ist die Ebene y=0, y wächst in den Raum hinein. Licht fällt flach von draussen durch ein Fenster darauf. */
const COMMON = `
#if __VERSION__>=300
#define TEX(s,u) textureLod(s,u,0.)
#else
#define TEX(s,u) texture2D(s,u)
#endif
uniform vec3 uSun;uniform sampler2D uMap;
const vec3 NIGHTC=vec3(5.,7.,11.)/255.;
const vec3 MOON=vec3(.78,.92,1.13);
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 disc(float i,float n,float r){float a=i*2.39996323+r*6.2831853;return vec2(cos(a),sin(a))*sqrt((i+.5)/n);}
float unpack(vec4 v){return 1.-dot(v,vec4(1.,1./255.,1./65025.,1./16581375.));}
// Lichtfleck des Fensters an der Decke: weich begrenzt, mit einem Hauch von Sprosse
float pool(vec2 p){vec2 d=normalize(uSun.xz);float u=dot(p,d),v=dot(p,vec2(-d.y,d.x));
  float w=4.9-u*.14;
  float a=(1.-smoothstep(w-1.5,w+1.1,abs(v)))*smoothstep(-7.6,-2.,u)*(1.-smoothstep(3.,8.6,u));
  a*=.55+.45*smoothstep(0.,.55,abs(v+1.1-u*.03));
  vec2 m=p-d*1.6;return a*exp(-dot(m,m)*.036)+.02*exp(-dot(p,p)*.012);}
// Filmkurve, sRGB und ein Rauschen von rund einer Stufe, damit die dunklen Verläufe nicht treppen
vec4 show(vec3 c){c=max(c,0.)*.52;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
  return vec4(NIGHTC+c*(1.-NIGHTC)+(ign(gl_FragCoord.xy)-.5)/200.,1.);}`;

const PIECE_VS = `varying vec3 vP,vN,vS;varying vec2 vI;uniform mat4 uSunMat;
void main(){vI=instanceColor.xy;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);vP=p.xyz;vN=mat3(instanceMatrix)*normal;
  vS=(uSunMat*vec4(p.xyz+normalize(vN)*.035,1.)).xyz*.5+.5;gl_Position=projectionMatrix*viewMatrix*p;}`;
const PIECE_FS = `${
  COMMON
}varying vec3 vP,vN,vS;varying vec2 vI;                 // vI: Weiss, Anteil schon aufgelöst
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP),L=uSun,H=normalize(L+V);
  float r=ign(gl_FragCoord.xy),sh=0.,bias=.0012+.0045*(1.-clamp(dot(N,L),0.,1.));
  for(int i=0;i<10;i++)sh+=step(vS.z-bias,unpack(TEX(uMap,vS.xy+disc(float(i),10.,r)*.0055)));
  sh*=.1;
  float white=vI.x,nl=dot(N,L),nv=max(dot(N,V),0.),nh=max(dot(N,H),0.),lit=pool(vP.xz-uSun.xz/uSun.y*vP.y);
  vec3 base=mix(vec3(.014,.016,.022),vec3(.50,.49,.45),white);
  float key=smoothstep(0.,1.,nl)*sh;
  float ceil=(.5-.5*N.y)*exp(-vP.y*.9);                                  // Widerschein der Decke
  float a=mix(.09,.13,white),q=nh*nh*(a-1.)+1.,spec=a/(3.14159*q*q)*smoothstep(0.,.25,nl)*sh;
  float rim=pow(1.-nv,4.)*(.35+.65*smoothstep(-.4,.6,nl));
  vec3 c=base*(key*2.4*lit+ceil*.3*lit+.012)*MOON;
  c+=MOON*lit*(spec*.05+rim*mix(.10,.16,white)*(.3+.7*sh));
  gl_FragColor=show(c*(1.-smoothstep(0.,.6,vI.y)));gl_FragColor.a=1.-smoothstep(.3,1.,vI.y);}`; // Geschlagene: erst Schatten, dann nichts
const DEPTH_FS = `${COMMON}varying vec2 vI;
void main(){if(ign(gl_FragCoord.xy)<vI.y)discard;float d=1.-gl_FragCoord.z;vec4 e=fract(d*vec4(1.,255.,65025.,16581375.));e-=e.yzww*vec4(1./255.,1./255.,1./255.,0.);gl_FragColor=e;}`;

const FLAT_VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
// Schatten auf der Decke, einmal pro Bild in fester Grösse: hart am Fuss, weich in der Ferne
const SOFT_FS = `${COMMON}varying vec2 vUv;uniform mat4 uSunMat;
void main(){vec3 s=(uSunMat*vec4((vUv.x*2.-1.)*${AREA.toFixed(2)},0.,(vUv.y*2.-1.)*${AREA.toFixed(2)},1.)).xyz*.5+.5;
  float r=ign(gl_FragCoord.xy),b=0.,n=0.,l=0.,z=s.z-.0006;
  for(int i=0;i<24;i++){float d=unpack(TEX(uMap,s.xy+disc(float(i),24.,r)*.026));if(d<z){b+=d;n++;}}
  if(n<.5){gl_FragColor=vec4(1.);return;}
  float w=clamp((s.z-b/n)*${REACH.toFixed(1)}*.17/${(2 * SUN).toFixed(1)},.0016,.03);
  for(int i=0;i<40;i++)l+=step(z,unpack(TEX(uMap,s.xy+disc(float(i),40.,r)*w)));
  gl_FragColor=vec4(vec3(l/40.),1.);}`;

const CEIL_VS = `varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const CEIL_FS = `${COMMON}varying vec3 vP;uniform float uReveal;
float cover(float d,float w){return smoothstep(-w,w,d);}
void main(){vec2 p=vP.xz;
  float grain=noise(vec3(p*1.7,1.))*.5+noise(vec3(p*5.3,4.))*.3+noise(vec3(p*23.,9.))*.2;      // Putz
  float e=fwidth(p.x)+fwidth(p.y)+.012;
  vec2 q=abs(fract(p)-.5),c=floor(p);                                     // Felder: x,z ganzzahlig an den Kanten
  float odd=mod(c.x+c.y,2.);
  float dark=mix(.5,odd,cover(.5-q.x,e*.5)*cover(.5-q.y,e*.5));
  float edge=max(abs(p.x),abs(p.y)),in8=1.-cover(edge-4.,e);
  float wave=smoothstep(0.,1.,uReveal*1.9-length(p)/6.-grain*.35);        // die Felder treten aus dem Putz hervor
  float tone=mix(.55,mix(.80,.10,dark),in8*wave);
  float line=(1.-cover(abs(edge-4.12)-.02,e*.6))*wave;                    // feine Leiste um das Brett
  tone=mix(tone,.2,line*.8);
  tone*=.86+.28*grain;
  vec2 t=p/${(2 * AREA).toFixed(2)}+.5;float sh=1.;
  if(max(abs(p.x),abs(p.y))<${(AREA - 0.05).toFixed(2)}){vec2 h=vec2(.75/SOFT,-.75/SOFT);sh=.25*(TEX(uMap,t+h.xx).r+TEX(uMap,t+h.xy).r+TEX(uMap,t+h.yx).r+TEX(uMap,t+h.yy).r);}
  float lit=pool(p);
  gl_FragColor=show(tone*MOON*(lit*(sh*.9+.03)+.003));}`;

/* ------------------------------------------------------------------------- */
function create(S, GEO, { Chess, reduced = false } = {}) {
  let W = null;
  let run = null;
  let held = null; // W: alles Gebaute, held: von aussen gesetzte Zeit (Tests)
  const K = reduced ? CALM : FULL;

  /* --- Partie: je Figur eine Liste von Wegen, jede Stellung ist eine reine Funktion der Zeit --- */
  function score() {
    const g = new Chess();
    const at = new Map();
    const men = [];
    const xz = (q) => [q.charCodeAt(0) - 100.5, 4.5 - +q[1]];
    for (const s of OPEN) g.move(s);
    g.board().forEach((row, r) =>
      row.forEach((p, f) => {
        if (!p) return;
        const q = 'abcdefgh'[f] + (8 - r);
        const [x, z] = xz(q);
        const m = {
          type: p.type,
          white: p.color === 'w',
          x,
          z,
          from: 1.25 + hypot(x, z) * 0.1 + ((men.length * 0.618) % 1) * 0.3,
          ways: [],
        };
        men.push(m);
        at.set(q, m);
      }),
    );
    const go = (a, b, t, ms, lift, swing = 0) => {
      const m = at.get(a);
      at.delete(a);
      at.set(b, m);
      m.ways.push({ a: xz(a), b: xz(b), t, ms, lift, swing });
    };
    LINE.forEach((san, i) => {
      const m = g.move(san);
      if (!m) throw new Error(`Illegal move ${san}`);
      const n = LINE.length - 1;
      const t = 2.6 + (6.05 * (i + 0.5 * sin((i / n) * 2 * PI))) / n;
      const ms = i === n ? 1.35 : 1.1; // am Anfang und am Schluss mehr Ruhe
      if (m.captured) {
        const v = at.get(m.to);
        at.delete(m.to);
        v.gone = t + 0.15;
        v.ms = ms * 0.95;
      }
      go(m.from, m.to, t, ms, m.piece === 'n' ? 0.62 : 0.22);
      if (m.flags.includes('k')) {
        go(`h${m.from[1]}`, `f${m.from[1]}`, t + 0.18, ms, 0.05, m.color === 'w' ? 0.95 : -0.95);
      }
    });
    return men;
  }

  /* --- Bauen, in Schritten, die je ein Bild lang Platz haben --- */
  function build() {
    const T = THREE;
    const R = S.renderer;
    const u = {
      uSun: { value: new T.Vector3() },
      uSunMat: { value: new T.Matrix4() },
      uReveal: { value: 1 },
    };
    const rt = (s, f) =>
      new T.WebGLRenderTarget(s, s, {
        minFilter: f,
        magFilter: f,
        generateMipmaps: false,
        stencilBuffer: false,
      });
    const small = min(S.size().w, S.size().h) < 600;
    const N = small ? 768 : 1024;
    const depth = rt(1024, T.NearestFilter);
    const soft = rt(N, T.LinearFilter);
    const mat = (vs, fs, map, o) =>
      new T.ShaderMaterial({
        vertexShader: vs,
        fragmentShader: fs,
        uniforms: { ...u, uMap: { value: map } },
        toneMapped: false,
        ...o,
      });
    const piece = mat(PIECE_VS, PIECE_FS, depth.texture);
    const ghost = mat(PIECE_VS, PIECE_FS, depth.texture, { transparent: true });
    const dark = mat(PIECE_VS, DEPTH_FS, null);
    const blur = mat(FLAT_VS, SOFT_FS, depth.texture, { depthTest: false, depthWrite: false });
    const ceil = mat(CEIL_VS, CEIL_FS, soft.texture, {
      extensions: { derivatives: true },
      defines: { SOFT: N.toFixed(1) },
    });
    const room = new T.Scene();
    const shade = new T.Scene();
    const flat = new T.Scene();
    const plane = new T.Mesh(new T.PlaneGeometry(120, 120).rotateX(-PI / 2), ceil);
    room.add(plane);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur);
    quad.frustumCulled = false;
    flat.add(quad);
    const men = score();
    const sets = [];
    // je Figurenart ein Satz für beide Farben; wer geschlagen wird, bekommt einen eigenen, durchsichtigen
    for (const list of [
      ...[...'prnbqk'].map((t) => men.filter((m) => m.type === t && !m.gone)),
      ...men.filter((m) => m.gone).map((m) => [m]),
    ]) {
      const n = list.length;
      const skin = list[0].gone ? ghost : piece;
      const at = new T.InstancedBufferAttribute(new Float32Array(n * 16), 16);
      const info = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      const add = (scene, geo, m) => {
        const o = new T.InstancedMesh(geo, m, 0);
        o.instanceMatrix = at;
        o.instanceColor = info;
        o.count = n;
        o.frustumCulled = false;
        scene.add(o);
      };
      for (const geo of GEO[list[0].type]) {
        add(room, geo, skin);
        add(shade, coarse(geo), dark);
      }
      sets.push({ list, at, info });
    }
    const sun = new T.OrthographicCamera(-SUN, SUN, SUN, -SUN, 0, REACH);
    const cam = new T.PerspectiveCamera(46, 1, 0.1, 90);
    const eye = new T.PerspectiveCamera();
    return { u, depth, soft, room, shade, flat, sets, sun, cam, eye, o: new T.Object3D() };
  }
  // Für den Schattenwurf genügt bei den Originalen jede vierte Kante der Drehteile; die Punkte bleiben geteilt. Die Netze aus slim.js bleiben, wie sie sind
  function coarse(geo) {
    const p = geo.parameters;
    if (!p || !p.points || p.segments % 4) return geo;
    const g = new THREE.BufferGeometry();
    const n = p.points.length;
    const ix = [];
    g.setAttribute('position', geo.attributes.position);
    g.setAttribute('normal', geo.attributes.normal);
    for (let i = 0; i < p.segments; i += 4) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j;
        const b = a + 4 * n;
        ix.push(a, b, a + 1, b + 1, a + 1, b);
      }
    }
    g.setIndex(ix);
    return g;
  }

  /* --- Zeichnen zur Zeit t --- */
  function pose(t) {
    const { o, sets } = W;
    for (const { list, at, info } of sets) {
      list.forEach((m, i) => {
        let [x, y, z] = [m.x, 0, m.z];
        for (const w of m.ways) {
          const k = clamp((t - w.t) / w.ms, 0, 1);
          if (!k) break;
          const e = glide(k);
          const h = sin(PI * e);
          x = mix(w.a[0], w.b[0], e);
          z = mix(w.a[1], w.b[1], e) + w.swing * h;
          y = w.lift * h;
        }
        if (!reduced) y -= 1.75 * Math.pow(1 - clamp((t - m.from) / 1.5, 0, 1), 3); // sinkt aus der Decke herab
        const g = m.gone && !reduced ? clamp((t - m.gone) / m.ms, 0, 1) : 0;
        o.position.set(x, y, z);
        o.rotation.y = TURN[m.type] ? TURN[m.type] + (m.white ? 0 : PI) : 0;
        o.scale.setScalar(g < 1 ? 1 : 0);
        o.updateMatrix();
        o.matrix.toArray(at.array, i * 16);
        info.setXYZ(i, m.white ? 1 : 0, g, 0);
      });
      at.needsUpdate = info.needsUpdate = true;
    }
  }

  function draw(t) {
    const R = S.renderer;
    const { u, sun, cam } = W;
    const { w, h } = S.size();
    const p = reduced ? 0.5 : t / K.end;
    pose(reduced ? 0 : t);
    // Licht: wandert langsam, als zöge draussen etwas vorbei
    const az = mix(-0.95, -0.45, p);
    const el = 0.58;
    u.uSun.value.set(sin(az) * cos(el), sin(el), cos(az) * cos(el));
    sun.position.copy(u.uSun.value).multiplyScalar(REACH / 2);
    sun.lookAt(0, 0, 0);
    sun.updateMatrixWorld();
    u.uSunMat.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
    u.uReveal.value = reduced ? 1 : ramp(1.1, 3.1, t);
    // Kamera: liegt unter dem Brett, Schwarz über sich, Weiss gegenüber. Kopfüber heisst hier: um 180° gerollt.
    const tall = w < h;
    const fov = tall ? 58 : 52;
    cam.fov = fov;
    cam.aspect = w / h;
    const k = tan((fov * PI) / 360);
    const d = max((tall ? 8.3 : 9.4) / (2 * k * cam.aspect), 6.5 / (2 * k)) * mix(1.05, 0.97, p);
    const phi = tall ? 0.68 : 0.84;
    const yaw = PI + (reduced ? 0.1 : mix(0.17, 0.05, p));
    const roll = reduced ? 0 : mix(0.035, -0.012, p);
    cam.position.set(sin(yaw) * sin(phi) * d, cos(phi) * d, cos(yaw) * sin(phi) * d + 0.1);
    cam.up.set(sin(roll), -1, 0);
    cam.lookAt(0, 0.25, tall ? -0.25 : -0.5);
    if (!reduced) {
      const o = 1 - ramp(0.6, 3.4, t);
      const c = ramp(K.fade - 0.5, K.back + 0.3, t);
      cam.rotateX(-0.42 * o * o - 0.3 * c * c);
    } // der Blick hebt sich und sinkt wieder
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (!reduced || run.fresh) {
      run.fresh = false; // in der ruhigen Fassung genügt ein Schatten für alle Bilder
      R.setRenderTarget(W.depth);
      R.render(W.shade, sun);
      R.setRenderTarget(W.soft);
      R.render(W.flat, sun);
    }
    R.setRenderTarget(null);
    R.render(W.room, cam);
  }

  // Das echte Brett von einer gekippten Kopie der Kamera aus: es sinkt unten aus dem Bild
  function board(pitch) {
    const e = W.eye;
    const c = S.camera;
    e.copy(c, false);
    e.rotateX(pitch);
    e.updateMatrixWorld();
    S.renderer.render(S.scene, e);
  }

  /* --- Seite: alles tritt zurück, nur solange der Traum dauert --- */
  const CSS = `body.is-dreaming{--ring:transparent;cursor:none}
body.is-asleep #app{pointer-events:none}
body.is-dreaming :is(#title,#compass,#signs,#card){opacity:calc(1 - var(--dream));transition:none}
body.is-dreaming #board::after{content:"";position:absolute;inset:0 0 auto;height:var(--board-h);z-index:-1;background:${NIGHT};opacity:var(--dream)}
body.is-dreaming #stage::after{content:"";position:absolute;inset:0;background:${NIGHT};opacity:var(--veil)}
@media (max-width:760px){body.is-dreaming #stage::before{content:"";position:absolute;z-index:1;inset:auto 0 0;height:32%;background:linear-gradient(transparent,${NIGHT} 92%);opacity:var(--dream)}}`;
  // is-asleep: Die Seite ist sichtbar zurückgetreten. Vorher gilt jede Eingabe noch ihr, nachher weckt sie nur (main.js)
  function page(dream, veil) {
    document.body.classList.toggle('is-asleep', dream > 0.35);
    const s = document.body.style;
    if (dream !== run.dream) s.setProperty('--dream', (run.dream = dream).toFixed(4));
    if (veil !== run.veil) s.setProperty('--veil', (run.veil = veil).toFixed(4));
  }

  /* --- Ablauf --- */
  // Zustand zur Zeit t: was zu sehen ist, wie dunkel, wie weit die Seite zurücktritt, wie weit der Blick gehoben ist
  function plan(t) {
    const up = t < K.dark;
    const down = t >= K.back;
    const k = reduced ? 0 : 0.34;
    return {
      ceil: !up && !down,
      veil: up
        ? ramp(0.1, K.dark - 0.05, t)
        : down
          ? 1 - ramp(K.back, K.end, t)
          : max(1 - ramp(K.dark, K.lit, t), ramp(K.fade, K.back - 0.03, t)),
      dream: down ? 1 - ramp(K.back + (K.end - K.back) * 0.15, K.end, t) : ramp(0, K.dark * 0.7, t),
      pitch: up
        ? k * Math.pow(clamp(t / K.dark, 0, 1), 2.2)
        : down
          ? k * Math.pow(1 - ramp(K.back - 0.6, K.end, t), 2)
          : 0,
    };
  }
  // Abbruch: aus dem Zustand von eben ins Dunkle und zurück zum Brett
  function leave(p, s) {
    const k = clamp(s / STOP, 0, 1);
    const cut = p.ceil ? 0.42 : 0;
    const b = ramp(cut, 1, k);
    const dim = ramp(0, cut || 1, k);
    return {
      ceil: k < cut,
      veil: k < cut ? mix(p.veil, 1, dim) : (p.ceil ? 1 : p.veil) * (1 - b),
      dream: p.dream * (1 - ramp(0, 1, k)),
      pitch: p.ceil ? 0 : p.pitch * (1 - b),
    };
  }

  const now = () => performance.now() / 1000;
  const clock = () => (held == null ? (run.t0 == null ? 0 : now() - run.t0) : held);
  function frame() {
    if (!run) return false;
    try {
      if (run.warm) {
        // je Bild ein Schritt; zu sehen ist weiter das echte Brett
        const step = run.warm.shift();
        if (step) {
          step();
          return false;
        }
        run.warm = null;
        run.t0 = now();
      }
      const t = clock();
      if (run.stop ? now() - run.stop.at >= STOP : t >= K.end) {
        finish();
        return false;
      }
      const p = run.stop ? leave(run.stop.p, now() - run.stop.at) : plan(t);
      page(p.dream, p.veil);
      p.ceil ? draw(t) : board(p.pitch);
      return true;
    } catch (e) {
      console.error(e);
      S.renderer.setRenderTarget(null);
      finish();
      return false;
    }
  }

  function finish() {
    if (!run) return;
    page(0, 0);
    void document.body.offsetWidth; // Seite zuerst ganz zurück, sonst blendet ihr eigener Übergang nach
    const r = run;
    run = null;
    held = null;
    clearTimeout(r.guard);
    document.removeEventListener('visibilitychange', hidden);
    S.override = r.before;
    S.resize = r.resize;
    document.body.classList.remove('is-dreaming', 'is-asleep');
    for (const n of ['--dream', '--veil']) document.body.style.removeProperty(n);
    if (!document.body.getAttribute('style')) document.body.removeAttribute('style');
    r.css.remove();
    r.done();
  }
  const hidden = () => {
    if (document.hidden) finish();
  }; // im Hintergrund zeichnet niemand mehr
  S.canvas.addEventListener('webglcontextrestored', () => {
    if (run) run.fresh = true;
  }); // auch der eine Schatten der ruhigen Fassung ist dann weg

  function play() {
    if (run) return run.promise;
    const r = (run = {
      before: S.override,
      resize: S.resize,
      css: document.createElement('style'),
      t0: null,
      stop: null,
      fresh: true,
    });
    r.promise = new Promise((ok) => {
      r.done = ok;
    });
    r.warm = W
      ? [() => draw(K.dark)]
      : [
          () => {
            W = build();
          },
          () => {
            S.renderer.compile(W.room, W.cam);
          },
          () => draw(K.dark),
        ];
    r.css.textContent = CSS;
    document.head.appendChild(r.css);
    page(0, 0);
    document.body.classList.add('is-dreaming');
    r.guard = setTimeout(finish, (K.end + 6) * 1000);
    document.addEventListener('visibilitychange', hidden);
    S.override = frame;
    S.resize = () => {
      r.resize();
      if (run === r && !r.warm) frame();
    }; // sonst blitzt beim Ändern der Fenstergrösse das Brett auf
    return r.promise;
  }
  function stop() {
    if (!run || run.stop) return;
    if (run.warm) return finish();
    run.stop = { at: now(), p: plan(clock()) };
    clearTimeout(run.guard);
    run.guard = setTimeout(finish, STOP * 1000 + 20);
  }

  return {
    play,
    stop,
    active: () => !!run,
    // Für Tests: Zeit anhalten (Sekunden), null lässt sie von dort an weiterlaufen
    seek(t) {
      if (run) {
        clearTimeout(run.guard);
        if (t == null && held != null && !run.warm) run.t0 = now() - held;
      }
      held = t;
    },
  };
}

export const Ceiling = { create };
