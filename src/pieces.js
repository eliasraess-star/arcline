/* Figuren: Geometrien, Material, Züge, Geschlagene. → OA.Pieces
   Auf dem Brett stehen vorgerechnete, vereinfachte Netze aus slim.js: eines je Figur, sieht gleich aus, ein Viertel der Dreiecke. */
(function(OA){'use strict';

/* Figurensatz: Drehteile (Lathe) + modellierte Köpfe (SDF + Surface Nets). three.js r128 */
function buildPieceGeometries(T){
  const V=(x,y)=>new T.Vector2(Math.max(0,x),y), SEG=96;
  // Profil-Baukasten: jede Kante bekommt eine Mini-Fase, damit das Licht sauber bricht
  const P=()=>{const a=[];const o={a,
    to(x,y){a.push([x,y]);return o},
    edge(x,y,b=.006){a.push([x-b*.3,y-b],[x,y-b*.3],[x,y+b*.3],[x-b*.3,y+b]);return o},
    bead(x,y,r,n=10){for(let i=0;i<=n;i++){const t=-Math.PI/2+Math.PI*i/n;a.push([x+Math.cos(t)*r,y+Math.sin(t)*r])}return o},
    curve(x0,y0,cx,cy,x1,y1,n=16){for(let i=0;i<=n;i++){const t=i/n,u=1-t;a.push([u*u*x0+2*u*t*cx+t*t*x1,u*u*y0+2*u*t*cy+t*t*y1])}return o},
    geo(){return new T.LatheGeometry(a.map(p=>V(...p)),SEG)}};return o};
  // gemeinsamer Fuss: Plinthe, Kehle, Wulst, Karnies
  const foot=(w,neck,y1)=>P().to(0,0).to(w-.012,0).to(w,.012).to(w,.05).to(w-.01,.062).to(w-.03,.066)
    .bead(w-.038,.088,.02).to(w-.045,.112).curve(w-.05,.114,w-.075,.19,w-.15,.205).to(w-.155,.212)
    .bead(w-.165,.226,.013).curve(w-.17,.242,neck+.015,.29,neck,y1);
  const G={};
  G.p=[foot(.33,.085,.43).to(.088,.44).edge(.165,.462).to(.15,.474).bead(.118,.486,.012).to(.09,.5)
      .curve(.09,.5,.085,.51,.092,.52).geo(), (()=>{const s=new T.SphereGeometry(.148,64,40);s.scale(1,.97,1);s.translate(0,.645,0);return s})()];
  // Turm: Schaft, Gesims, acht einzeln gefaste Zinnen, vertiefte Plattform
  G.r=[foot(.36,.175,.5).curve(.175,.5,.172,.58,.2,.62).bead(.2,.632,.012).to(.21,.648).curve(.21,.65,.225,.69,.268,.7)
      .edge(.272,.712).to(.272,.775).to(.268,.781).to(.2,.781).to(.196,.777).to(.19,.735).to(0,.728).geo()];
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2,h=.27,s=new T.Shape();s.absarc(0,0,.262,a-h,a+h,false);s.absarc(0,0,.206,a+h,a-h,true);s.closePath();
    const g=new T.ExtrudeGeometry(s,{depth:.085,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:3,curveSegments:14});g.rotateX(-Math.PI/2);g.translate(0,.779,0);G.r.push(g)}
  // Dame: gekelchte Krone mit neun geschwungenen Zacken
  const crown=P().to(.1,.86).curve(.1,.86,.125,1.0,.225,1.1).to(.232,1.112).to(.224,1.12).to(.2,1.112).curve(.2,1.112,.15,1.075,0,1.07).geo();
  {const p=crown.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(x,z),k=Math.max(0,Math.min(1,(y-1.0)/.1))*Math.max(0,Math.min(1,(r-.15)/.05));
    if(k>0){const c=Math.pow(Math.abs(Math.cos(Math.atan2(z,x)*4.5)),.8),f=1+k*.06*(c-.4);p.setXYZ(i,x*f,y+k*.062*(c-.55),z*f)}}crown.computeVertexNormals()}
  const collar=(o,y,w,n)=>o.curve(n,y-.03,n+.012,y-.008,w-.012,y-.006,10).edge(w,y+.002).to(w-.02,y+.014).bead(w-.045,y+.028,.014).to(w-.075,y+.044).bead(w-.085,y+.056,.011).to(w-.1,y+.07);
  G.q=[collar(foot(.375,.1,.735),.775,.205,.1).to(.1,.865).geo(),crown,
      (()=>{const s=new T.SphereGeometry(.105,48,20,0,Math.PI*2,0,Math.PI/2);s.scale(1,.75,1);s.translate(0,1.07,0);return s})(),
      (()=>{const s=new T.SphereGeometry(.042,32,24);s.translate(0,1.178,0);return s})()];
  // König: höhere Krone, Kuppel, Tatzenkreuz mit Fase
  const cross=(()=>{const s=new T.Shape(),n=.018,w=.05,L=.088;s.moveTo(-n,-n);
    [[-w,-L],[w,-L],[n,-n],[L,-w],[L,w],[n,n],[w,L],[-w,L],[-n,n],[-L,w],[-L,-w],[-n,-n]].forEach(([x,y])=>s.lineTo(x,y));
    const g=new T.ExtrudeGeometry(s,{depth:.026,bevelEnabled:true,bevelSize:.007,bevelThickness:.009,bevelSegments:4});g.translate(0,1.395,-.013);return g})();
  G.k=[collar(foot(.385,.108,.795),.835,.215,.108).to(.108,.925).curve(.108,.925,.13,1.07,.212,1.155).bead(.208,1.168,.012).to(.2,1.182)
      .curve(.2,1.184,.16,1.24,.05,1.258).to(.034,1.264).bead(.026,1.28,.014).to(.02,1.3).to(0,1.302).geo(),cross];

  /* --- SDF-Werkzeug für Läufer und Springer --- */
  const {hypot,min,max,abs,sin,cos}=Math,cl=(x,a,b)=>x<a?a:x>b?b:x;
  const su=(a,b,k)=>{const h=max(k-abs(a-b),0)/k;return min(a,b)-h*h*k*.25}, ss=(a,b,k)=>-su(-a,b,k);
  const ell=(x,y,z,a,b,c)=>{const k0=hypot(x/a,y/b,z/c),k1=hypot(x/a/a,y/b/b,z/c/c);return k1?k0*(k0-1)/k1:-min(a,b,c)};
  // Kapsel mit zwei Radien, Tiefe z um fz gestaucht
  const cap=(x,y,z,ax,ay,bx,by,ra,rb,fz=1)=>{const dx=bx-ax,dy=by-ay,t=cl(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);return hypot(x-ax-dx*t,y-ay-dy*t,z/fz)-(ra+(rb-ra)*t)};
  function nets(f,b,h){ // Surface Nets, ohne Tabellen
    const n=[0,1,2].map(i=>Math.ceil((b[i+3]-b[i])/h)+1),[X,Y,Z]=n,D=new Float32Array(X*Y*Z),id=(i,j,k)=>i+X*(j+Y*k);
    for(let k=0;k<Z;k++)for(let j=0;j<Y;j++)for(let i=0;i<X;i++)D[id(i,j,k)]=f(b[0]+i*h,b[1]+j*h,b[2]+k*h);
    const vi=new Int32Array(X*Y*Z).fill(-1),pos=[],idx=[];
    for(let k=0;k<Z-1;k++)for(let j=0;j<Y-1;j++)for(let i=0;i<X-1;i++){let c=0,sx=0,sy=0,sz=0;
      const e=(a,b2,c2,d,e2,f2)=>{const p=D[id(i+a,j+b2,k+c2)],q=D[id(i+d,j+e2,k+f2)];if((p<0)!==(q<0)){const t=p/(p-q);sx+=a+(d-a)*t;sy+=b2+(e2-b2)*t;sz+=c2+(f2-c2)*t;c++}};
      for(let u=0;u<2;u++)for(let v=0;v<2;v++){e(0,u,v,1,u,v);e(u,0,v,u,1,v);e(u,v,0,u,v,1)}
      if(c){vi[id(i,j,k)]=pos.length/3;pos.push(b[0]+(i+sx/c)*h,b[1]+(j+sy/c)*h,b[2]+(k+sz/c)*h)}}
    const quad=(a,b2,c,d,fl)=>fl?idx.push(a,b2,c,a,c,d):idx.push(a,c,b2,a,d,c);
    for(let k=1;k<Z-1;k++)for(let j=1;j<Y-1;j++)for(let i=1;i<X-1;i++){const s=D[id(i,j,k)]<0;
      if(s!==(D[id(i+1,j,k)]<0))quad(vi[id(i,j-1,k-1)],vi[id(i,j,k-1)],vi[id(i,j,k)],vi[id(i,j-1,k)],s);
      if(s!==(D[id(i,j+1,k)]<0))quad(vi[id(i-1,j,k-1)],vi[id(i-1,j,k)],vi[id(i,j,k)],vi[id(i,j,k-1)],s);
      if(s!==(D[id(i,j,k+1)]<0))quad(vi[id(i-1,j-1,k)],vi[id(i,j-1,k)],vi[id(i,j,k)],vi[id(i-1,j,k)],s)}
    const g=new T.BufferGeometry(),N=new Float32Array(pos.length),q=h*.6;
    for(let i=0;i<pos.length;i+=3){const x=pos[i],y=pos[i+1],z=pos[i+2],a=f(x+q,y,z)-f(x-q,y,z),b2=f(x,y+q,z)-f(x,y-q,z),c=f(x,y,z+q)-f(x,y,z-q),l=hypot(a,b2,c)||1;N[i]=a/l;N[i+1]=b2/l;N[i+2]=c/l}
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setIndex(idx);return g}
  // Läufer: Mitra mit schrägem Einschnitt
  const mitre=(x,y,z)=>{const r=hypot(x,z),Y=y-.8;let d=Y>0?ell(r,Y,0,.142,.235,.142):ell(r,Y,0,.142,.13,.142);
    const u=(x-.05)*.52+(y-.9)*.854,v=(x-.05)*.854-(y-.9)*.52;return ss(d,max(abs(v)-.013,-u-.075),.008)};
  G.b=[collar(foot(.345,.088,.555),.592,.185,.088).to(.08,.69).geo(),nets(mitre,[-.17,.65,-.17,.17,1.06,.17],.0085),
      (()=>{const s=new T.SphereGeometry(.036,32,24);s.translate(0,1.058,0);return s})()];
  // Springer: Blick nach +x. Hals, Schädel, Maul, Kiefer, Ohren, Mähne, Auge, Nüster, Maulspalte
  const MANE=[[-.045,.9],[-.12,.845],[-.18,.76],[-.212,.66],[-.22,.55],[-.205,.44],[-.19,.35]];
  const horse=(x,y,z)=>{const s=abs(z);
    let d=cap(x,y,z,-.03,.27,-.075,.5,.2,.165,.78);
    d=su(d,cap(x,y,z,-.075,.5,-.015,.76,.16,.115,.74),.08);
    d=su(d,cap(x,y,z,-.01,.79,.2,.6,.112,.068,.8),.05);
    d=su(d,ell(x-.045,y-.685,s-.035,.092,.1,.062),.035);
    d=su(d,cap(x,y,z,.19,.612,.232,.572,.066,.058,.86),.03);
    d=su(d,ell(x-.09,y-.42,z,.1,.15,.11),.09);
    d=su(d,cap(x,y,s-.05,-.045,.86,-.062,.975,.036,.008,.8),.022);
    d=ss(d,cap(x,y,s-.066,-.022,.885,-.05,.955,.013,.004),.012);
    // Mähne: Kamm entlang des Nackens mit schrägen Strähnen
    let q=9,L=0,acc=0;for(let i=0;i<MANE.length-1;i++){const [ax,ay]=MANE[i],[bx,by]=MANE[i+1],dx=bx-ax,dy=by-ay,l=hypot(dx,dy),
      t=cl(((x-ax)*dx+(y-ay)*dy)/(l*l),0,1),e=hypot(x-ax-dx*t,y-ay-dy*t);if(e<q){q=e;L=acc+l*t}acc+=l}
    const out=q*(x+y*.18<-.09?1:.8);                                            // Strähnen laufen schräg nach unten
    d=su(d,hypot(q/1.25,z/1.05)-.062+.0105*(.5+.5*sin(L*62+out*48)),.012);
    d=su(d,cap(x,y,s,.005,.895,.05,.82,.028,.018,1),.02);                     // Stirnlocke
    d=su(d,ell(x-.072,y-.765,s-.086,.04,.016,.016),.014);                     // Brauenbogen
    d=ss(d,ell(x-.077,y-.738,s-.098,.03,.022,.02),.01);                       // Augenhöhle
    d=ss(d,ell(x-.246,y-.607,s-.042,.017,.012,.02),.012);                     // Nüster
    d=ss(d,max(abs((y-.566)-(x-.24)*-.42)-.008,.16-x),.014);           // Maulspalte
    d=ss(d,cap(x,y,s-.1,.02,.6,.115,.635,.012,.006),.03);                     // Kieferkante
    return max(d,.255-y)};
  G.n=[foot(.36,.19,.262).to(.21,.268).bead(.215,.281,.013).to(.2,.296).to(0,.3).geo(),nets(horse,[-.36,.24,-.24,.34,1.02,.24],.0085),
      ...[1,-1].map(k=>{const s=new T.SphereGeometry(.0185,24,18);s.translate(.077,.739,.079*k);return s})];
  return G}

const WOOD={w:{hex:'#e8d3ab',roughness:.36},b:{hex:'#2b1c14',roughness:.3}};   // Buchsbaum, Ebenholz
const TURN={n:.75,b:.75};                    // Springer und Läufer schräg, Schwarz zusätzlich um π
const HOP=.45, KNIGHT_HOP=.9, FLY=1.35;      // Bogenhöhen: Zug, Springer, Geschlagene über die Figuren hinweg
const LAND=.016;                             // ab dieser Resthöhe steht die Figur fürs Auge: nach 86 % der Zeit, der Springer nach 89 %
const ROOK_SWING=1;                          // Rochade: der Turm schwingt hinter dem König vorbei
const TAKEN=.8, TABLE=-.36;                  // Geschlagene: Skala und Tischhöhe
const TRAY={x:5.3,z:-3.5,row:.74,step:.74};  // erste Reihe, Beginn hinten; grösster Fuss mal .8 = .616 breit
// Trefferkörper je Typ: Zylinder [Radius, Höhe] für Fuss und Körper
const BODY={
  p:[[.33,.24],[.17,.8]], r:[[.36,.24],[.28,.88]], n:[[.36,.3],[.3,1]],
  b:[[.345,.24],[.19,1.1]], q:[[.375,.24],[.24,1.23]], k:[[.385,.24],[.225,1.5]]};

const ease=t=>t<.5?4*t*t*t:1-Math.pow(2-2*t,3)/2;
const other=c=>c==='w'?'b':'w';

// Abstand auf dem Strahl bis zum stehenden Zylinder (Mantel und Deckel), sonst Infinity
function hitCylinder(o,d,c,r,h){
  const x=o.x-c.x,y=o.y-c.y,z=o.z-c.z,a=d.x*d.x+d.z*d.z,b=x*d.x+z*d.z,q=x*x+z*z-r*r;
  let best=Infinity;
  if(d.y<0){const t=(h-y)/d.y,u=x+t*d.x,v=z+t*d.z;if(t>=0&&u*u+v*v<=r*r)best=t}
  const disc=b*b-a*q;
  if(a>1e-9&&disc>=0){const t=(-b-Math.sqrt(disc))/a,v=y+t*d.y;if(t>=0&&v>=0&&v<=h&&t<best)best=t}
  return best}

function create(S,GEO,opts){
  const reduced=!!(opts&&opts.reduced);
  const group=new THREE.Group();group.name='pieces';S.scene.add(group);
  const material={};
  for(const c of ['w','b'])material[c]=new THREE.MeshPhysicalMaterial({color:S.lin(WOOD[c].hex),roughness:WOOD[c].roughness,
    metalness:0,clearcoat:.35,clearcoatRoughness:.3,envMapIntensity:.7});

  const board=new Map();                     // Feld → Group
  const taken={w:[],b:[]};                   // Geschlagene nach Farbe, in Reihenfolge
  const spare={};                            // abgelegte Groups je 'wq', zur Wiederverwendung
  let run=null;                              // laufende Animation

  function take(color,type){
    const key=color+type;let g=spare[key]&&spare[key].pop();
    if(!g){
      g=new THREE.Group();g.name=key;g.userData={color,type};
      for(const geo of GEO[type]){const m=new THREE.Mesh(geo,material[color]);m.castShadow=m.receiveShadow=true;g.add(m)}
      if(TURN[type])g.rotation.y=TURN[type]+(color==='b'?Math.PI:0)}
    g.scale.setScalar(1);g.visible=true;group.add(g);
    return g}
  function drop(g){group.remove(g);const key=g.name;(spare[key]=spare[key]||[]).push(g)}

  // Platz neben dem Brett: Weiss rechts, Schwarz links, Reihen zu acht von hinten nach vorn
  function slot(color,i){
    return new THREE.Vector3((color==='w'?1:-1)*(TRAY.x+Math.floor(i/8)*TRAY.row),TABLE,TRAY.z+(i%8)*TRAY.step)}

  /* Eine Spur beschreibt den Weg einer Group von e=0 (vor dem Zug) bis e=1 (nach dem Zug).
     Zurücknehmen spielt dieselben Spuren rückwärts. An den Enden gelten die exakten Werte. */
  function pose(k,e){
    const g=k.g,end=e<=0?k.a:e>=1?k.b:null;
    if(end)g.position.copy(end);
    else{
      const h=Math.sin(Math.PI*e),p=k.fly?e*e*(3-2*e):e;                     // Geschlagene: erst heben, dann gleiten, dann absetzen
      g.position.set(k.a.x+(k.b.x-k.a.x)*p,k.a.y+(k.b.y-k.a.y)*e+k.lift*h,k.a.z+(k.b.z-k.a.z)*p+(k.swing||0)*h)}
    const u=k.late?Math.max(0,2*e-1):e,s=u<=0?k.s0:u>=1?k.s1:k.s0+(k.s1-k.s0)*u;
    g.visible=s>.001;g.scale.setScalar(Math.max(s,.001))}

  // Zug auf Feldliste und Geschlagene anwenden; liefert Spuren und die danach überflüssige Group
  function apply(m,back){
    const start=back?m.to:m.from,mover=board.get(start),foe=other(m.color),tracks=[];
    const prey=m.flags.includes('e')?m.to[0]+m.from[1]:m.to;                  // Feld des Geschlagenen
    if(!mover||mover.userData.color!==m.color)throw new Error('pieces: no '+m.color+' piece on '+start);
    if(m.captured&&!(back?taken[foe].length:board.has(prey)))throw new Error('pieces: nothing captured on '+prey);
    const a=S.pos(m.from),b=S.pos(m.to),lift=m.piece==='n'?KNIGHT_HOP:HOP;
    let gone=null,stay=mover;
    board.delete(start);
    if(m.promotion){                         // Bauer und neue Figur wechseln in der zweiten Weghälfte
      stay=take(m.color,back?'p':m.promotion);gone=mover;
      const pawn=back?stay:mover,made=back?mover:stay;
      tracks.push({g:pawn,a,b,lift,s0:1,s1:0,late:true},{g:made,a,b,lift,s0:0,s1:1,late:true})
    }else tracks.push({g:mover,a,b,lift,s0:1,s1:1});
    if(m.captured){
      const list=taken[foe];let v;
      if(back){v=list.pop();board.set(prey,v)}
      else{v=board.get(prey);board.delete(prey);list.push(v)}
      tracks.push({g:v,a:S.pos(prey),b:slot(foe,back?list.length:list.length-1),lift:FLY,fly:true,s0:1,s1:TAKEN})}
    board.set(back?m.from:m.to,stay);
    const side=m.flags.includes('k')?['h','f']:m.flags.includes('q')?['a','d']:null;
    if(side){
      const [f,t]=side.map(x=>x+m.from[1]),rook=board.get(back?t:f);
      board.delete(back?t:f);board.set(back?f:t,rook);
      tracks.push({g:rook,a:S.pos(f),b:S.pos(t),lift:0,swing:m.color==='w'?ROOK_SWING:-ROOK_SWING,s0:1,s1:1})}
    return {tracks,gone,back}}

  // Aufsetzen der ziehenden Figur melden, genau einmal je Zug
  function land(r){const f=r.onLand;r.onLand=null;if(f)f()}
  function finish(){
    const r=run;run=null;if(!r)return;
    for(const k of r.tracks)pose(k,r.back?0:1);
    if(r.gone)drop(r.gone);
    S.touchShadows();try{land(r)}finally{r.done()}}

  function play(m,back,opts){
    const ms=opts&&opts.ms!==undefined?opts.ms:420;
    finish();                                // läuft noch etwas, zuerst sauber abschliessen
    return new Promise(done=>{               // Fehler in apply() lehnt die Promise ab
      run=Object.assign(apply(m,back),{ms,done,t0:null,onLand:opts&&opts.onLand});
      if(reduced||!(ms>0))return finish();
      for(const k of run.tracks)pose(k,back?1:0);
      S.touchShadows()})}

  S.onFrame((dt,now)=>{
    if(!run)return false;
    if(run.t0===null)run.t0=now;             // Uhr beginnt mit dem ersten gezeichneten Bild
    const t=(now-run.t0)/run.ms;
    if(t>=1)finish();
    else{const e=ease(Math.max(0,t));
      for(const k of run.tracks)pose(k,run.back?1-e:e);
      S.touchShadows();if(e>.5&&run.tracks[0].lift*Math.sin(Math.PI*e)<LAND)land(run)}
    return true});

  return {
    group,
    sync(line,ply,ChessCtor){
      const game=new ChessCtor(),lost={w:[],b:[]},n=ply===undefined?line.length:ply;
      for(let i=0;i<n;i++){
        const m=game.move(line[i],{sloppy:true});
        if(!m)throw new Error('pieces: illegal move '+line[i]);
        if(m.captured)lost[other(m.color)].push(m.captured)}
      finish();
      for(const g of [...board.values(),...taken.w,...taken.b])drop(g);
      board.clear();
      game.board().forEach((row,r)=>row.forEach((p,f)=>{if(!p)return;
        const sq='abcdefgh'[f]+(8-r),g=take(p.color,p.type);g.position.copy(S.pos(sq));board.set(sq,g)}));
      for(const c of ['w','b'])taken[c]=lost[c].map((type,i)=>{
        const g=take(c,type);g.position.copy(slot(c,i));g.scale.setScalar(TAKEN);return g});
      S.touchShadows()},
    // opts: {ms, onLand}. onLand kommt, wenn die ziehende Figur sichtbar aufsetzt, spätestens beim Abschliessen
    move:(m,opts)=>play(m,false,opts),
    unmove:(m,opts)=>play(m,true,opts),
    settle:finish,                           // laufenden Zug sofort abschliessen
    // exact: nur wenn der Strahl die sichtbare Figur wirklich trifft. Die Zylinder wählen vor, das Netz entscheidet, die vorderste gilt.
    pick(raycaster,exact){
      const {origin,direction}=raycaster.ray,near=[];
      for(const [sq,g] of board){let distance=Infinity;
        for(const [r,h] of BODY[g.userData.type])distance=Math.min(distance,hitCylinder(origin,direction,g.position,r,h));
        if(distance<Infinity)near.push({sq,distance})}
      if(exact)for(const n of near){const hit=raycaster.intersectObject(board.get(n.sq),true)[0];n.distance=hit?hit.distance:Infinity}
      return near.filter(n=>n.distance<Infinity).sort((a,b)=>a.distance-b.distance)[0]||null},
    at:sq=>board.get(sq)||null}}

/* Zwei kleine Nacharbeiten an den fertigen Geometrien, der Code oben bleibt unverändert.
   Krone der Dame: beim Neuberechnen der Normalen ging der weiche Übergang an der Naht verloren.
   Bauer und Läufer: der Hals endet knapp unter dem Kopf, durch den Spalt sah man das Brett. */
function smoothSeam(geo){
  const N=geo.attributes.normal,rows=geo.parameters.points.length,last=geo.parameters.segments*rows,v=new THREE.Vector3(),w=new THREE.Vector3();
  for(let j=0;j<rows;j++){
    v.fromBufferAttribute(N,j).add(w.fromBufferAttribute(N,last+j)).normalize();
    N.setXYZ(j,v.x,v.y,v.z);N.setXYZ(last+j,v.x,v.y,v.z)}}
function closeNeck(geo,y){                   // oberster Ring des Drehteils reicht bis in den Kopf
  const p=geo.attributes.position,rows=geo.parameters.points.length;
  for(let i=rows-1;i<p.count;i+=rows)p.setY(i,y)}

// Das Original in voller Auflösung: Vorlage für die vereinfachten Netze in src/slim.js, und Rückhalt, falls die fehlen
function fine(T){
  const G=buildPieceGeometries(T);
  smoothSeam(G.q[1]);closeNeck(G.p[0],.54);closeNeck(G.b[0],.7);
  return G}
function buildGeometries(T){
  if(OA.Slim)try{return OA.Slim.read(T)}catch(e){console.error(e)}
  return fine(T)}

OA.Pieces={buildGeometries,fine,create};
})(window.OA=window.OA||{});
