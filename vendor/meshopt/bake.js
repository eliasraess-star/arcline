// Rechnet die Figuren einmal vor und schreibt src/slim.js:  node vendor/meshopt/bake.js
// Neu laufen lassen, wenn sich buildPieceGeometries oder die Nacharbeiten in src/pieces.js ändern. tools/build.js prüft das am Stempel.
// Drehteile werden zum Profil gekürzt und bleiben vollkommen rund, alles andere vereinfacht meshoptimizer (MIT).
const fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'../..'),rd=f=>fs.readFileSync(path.join(R,f),'utf8');
const T=require(path.join(R,'vendor/three/three.min.js')),stamp=require('./stamp');
globalThis.window=globalThis;globalThis.THREE=T;new Function(rd('src/pieces.js'))();
const M=new Function(rd('vendor/meshopt/meshopt_simplifier.js').replace(/export \{[^}]*\};?\s*$/,'')+';return MeshoptSimplifier')();
const STEP=8192,OCT=1023,FINE=1e4;                            // Raster: 1/8192 Feld für den Ort, 2 × 11 Bit für die Normale; Profile auf 1/10000
// Erlaubte Fehler in Feldern. SAG: Sehne gegen Bogen, LINE: Profil gegen Original, SHADE: Winkelfehler der Normale (rad) mal Länge, TILT: Winkelfehler allein,
// KEEP: Dreiecke der freien Formen, W: Gewicht der Normalen (Glanzlichter)
const O=Object.assign({SAG:.0006,LINE:.001,SHADE:.002,TILT:.15,KEEP:{r:1300,n:8000,b:3000,q:2900,k:236},W:1},JSON.parse(process.env.SLIM||'{}'));
const SEGS=[16,24,32,40,48,56,64,80,96];

/* --- Drehteile --- */
// Zeilen [Radius, Höhe, Winkel der Normale] von unten nach oben, oder null, wenn das Teil nicht rund ist.
// Die Nahtspalte zählt nicht: three.js mittelt ihre Normalen ungenau
function profile(g){
  const p=g.attributes.position,n=g.attributes.normal,q=g.parameters||{},lathe=g.type==='LatheGeometry';if(!lathe&&g.type!=='SphereGeometry')return null;
  const rows=lathe?q.points.length:q.heightSegments+1,cols=(lathe?q.segments:q.widthSegments)+1,out=[];
  for(let j=0;j<rows;j++){let row=null;
    for(let i=1;i<cols-1;i++){const k=lathe?i*rows+j:j*cols+i,x=p.getX(k),z=p.getZ(k),r=Math.hypot(x,z),y=p.getY(k),nr=r<1e-5?0:(n.getX(k)*x+n.getZ(k)*z)/r;
      const v=[r<1e-5?0:r,y,Math.atan2(n.getY(k),nr)];if(!row)row=v;else if(Math.abs(row[0]-r)>2e-5||Math.abs(row[1]-y)>2e-5||(r>1e-5&&Math.abs(row[2]-v[2])>.02))return null}
    out.push(row)}
  return lathe?out:out.reverse()}
// So wenige Zeilen wie möglich: kürzester Weg, auf dem Lage und Normale überall im Rahmen bleiben. Doppelte Zeilen sind harte Kanten
function thin(rows,LINE){
  const N=rows.length,cost=new Float64Array(N).fill(Infinity),from=new Int32Array(N);cost[0]=0;const turn=(a,b)=>{let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d};
  const same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6;
  for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){const a=rows[i],b=rows[j],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);let ok=true,bad=0;
    for(let k=i;k<j&&ok;k++){if(same(rows[k],rows[k+1])&&j>i+1&&Math.abs(turn(rows[k][2],rows[k+1][2]))>.03)ok=false}
    for(let k=i+1;k<j&&ok;k++){const c=rows[k],t=L?((c[0]-a[0])*dx+(c[1]-a[1])*dy)/L/L:0;if(t<-.001||t>1.001){ok=false;break}
      const off=Math.abs((c[0]-a[0])*dy-(c[1]-a[1])*dx)/L,e=Math.abs(turn(a[2]+turn(a[2],b[2])*t,c[2])),s=e*L;if(off>LINE||s>O.SHADE||e>O.TILT)ok=false;bad+=off/LINE+s/O.SHADE}
    if(!ok&&j>i+40)break;if(!ok)continue;const w=cost[i]+1+bad*.01;if(w<cost[j]){cost[j]=w;from[j]=i}}
  const keep=[];for(let i=N-1;;i=from[i]){keep.push(rows[i]);if(!i)break}return keep.reverse()}
const ring=(r,sag)=>r<1e-6?1:SEGS.find(n=>r*(1-Math.cos(Math.PI/n))<=sag)||96;
// Sehnen liegen innen: die Ecken rücken um den halben Fehler nach aussen, damit der Umriss im Mittel auf dem Original liegt
function lathe(rows){const all=rows,far=Math.max(...rows.map(r=>r[0])),line=Math.min(O.LINE,far*.014),keep=thin(rows,line),at=keep.map(r=>all.indexOf(r));
  const push=keep.map((r,i)=>{let s=0,n=0;for(const [a,b] of [[i-1,i],[i,i+1]]){if(a<0||b>=keep.length)continue;const A=keep[a],B=keep[b],dx=B[0]-A[0],dy=B[1]-A[1],L=Math.hypot(dx,dy);if(!L)continue;
      let m=0;for(let k=at[a]+1;k<at[b];k++){const d=((all[k][0]-A[0])*dy-(all[k][1]-A[1])*dx)/L;if(Math.abs(d)>Math.abs(m))m=d}s+=m;n++}return n?s/n/2:0});   // > 0: Original liegt rechts der Laufrichtung, also aussen
  return keep.map(([r,y,a],i)=>{const n=ring(r,Math.min(O.SAG,far*.009)),out=r<1e-6||y<.012?0:push[i],R=r<1e-6?0:r+Math.cos(a)*out,g=r*(Math.cos(Math.PI/96)-Math.cos(Math.PI/n))/2;
    return[Math.round((R+(r<1e-6?0:g))*FINE),Math.round((y+Math.sin(a)*out)*FINE),Math.round(a*1000),n]})}
const count=rows=>rows.reduce((s,r,i)=>{const q=rows[i+1];return !q||q[0]===r[0]&&q[1]===r[1]?s:s+(r[3]>1?r[3]:0)+(q[3]>1?q[3]:0)},0);

/* --- Freie Formen --- */
// Extrudierte Teile sind Dreieck für Dreieck flach. Flache Winkel (gebogene Wand) werden weich, Kanten und Fasen bleiben hart
function crease(g,deg=12){const p=g.attributes.position,n=g.attributes.normal,by=new Map(),out=new Float32Array(p.count*3),lim=Math.cos(deg*Math.PI/180);
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e5)).join(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),area=[];
  for(let i=0;i<p.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);area.push(b.cross(c).length())}
  for(let i=0;i<p.count;i++){const k=key(i);by.has(k)?by.get(k).push(i):by.set(k,[i])}
  for(let i=0;i<p.count;i++){a.fromBufferAttribute(n,i);c.set(0,0,0);for(const j of by.get(key(i))){b.fromBufferAttribute(n,j);if(b.dot(a)>lim)c.addScaledVector(b,area[j/3|0])}c.normalize().toArray(out,i*3)}
  g.setAttribute('normal',new T.BufferAttribute(out,3));return g}

// Teile zu einem Netz: gleiche Ecken (Ort und Normale) teilen, entartete Dreiecke weglassen
function weld(geos){const map=new Map(),pos=[],nor=[],idx=[],A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
  for(const g of geos){const p=g.attributes.position,n=g.attributes.normal,ix=g.index?g.index.array:Array.from({length:p.count},(_,i)=>i),at=[];
    for(let i=0;i<p.count;i++){const v=[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)],k=v.map((x,j)=>Math.round(x*(j<3?1e6:2e3))+0).join();
      if(!map.has(k)){map.set(k,pos.length/3);pos.push(v[0],v[1],v[2]);nor.push(v[3],v[4],v[5])}at.push(map.get(k))}
    for(let i=0;i<ix.length;i+=3){const t=[at[ix[i]],at[ix[i+1]],at[ix[i+2]]];
      A.fromArray(pos,t[0]*3);B.fromArray(pos,t[1]*3).sub(A);C.fromArray(pos,t[2]*3).sub(A);if(B.cross(C).length()>1e-10)idx.push(...t)}}
  return{pos:new Float32Array(pos),nor:new Float32Array(nor),idx:new Uint32Array(idx)}}
function slim(m,keep){const w=O.W,n=M.simplifyWithUpdate(m.idx,m.pos,3,m.nor,3,[w,w,w],null,Math.min(m.idx.length,keep*3),.01,['ErrorAbsolute'])[0];return{...m,idx:m.idx.slice(0,n)}}

// Auf das Raster setzen. Normale als Oktaeder: zwei Zahlen statt drei
function snap(m){const map=new Map(),q=[],at=new Map(),tri=[],sg=x=>x<0?-1:1;
  const put=i=>{if(at.has(i))return at.get(i);const p=m.pos.subarray(i*3,i*3+3);let [x,y,z]=m.nor.subarray(i*3,i*3+3);const l=Math.abs(x)+Math.abs(y)+Math.abs(z);x/=l;y/=l;z/=l;
    const [u,v]=y<0?[(1-Math.abs(z))*sg(x),(1-Math.abs(x))*sg(z)]:[x,z],r=[...p].map(c=>Math.round(c*STEP)).concat(Math.round(u*OCT),Math.round(v*OCT)),k=r.join();
    if(!map.has(k)){map.set(k,q.length);q.push(r)}at.set(i,map.get(k));return map.get(k)};
  for(let i=0;i<m.idx.length;i+=3){const t=[put(m.idx[i]),put(m.idx[i+1]),put(m.idx[i+2])];if(new Set(t.map(j=>q[j].slice(0,3).join())).size===3)tri.push(t)}
  return{q,tri}}

// Von Dreieck zu Nachbar über die Kanten wandern: je Kante 2 Bit, neue Ecken als Abweichung vom Parallelogramm (Gegenstück in slim.template.js)
function pack({q,tri}){const V=q.length,half=new Map(),seen=new Uint8Array(tri.length),id=new Int32Array(V).fill(-1),ops=[],refs=[],res=[[],[],[],[],[]],stack=[];let top=0;
  tri.forEach((t,i)=>t.forEach((a,j)=>{const k=a*V+t[(j+1)%3];half.set(k,half.has(k)?-1:i)}));                    // doppelte Kanten gelten als Rand
  const num=(l,x)=>{while(x>127){l.push(x&127|128);x>>>=7}l.push(x)},zig=x=>x<0?-2*x-1:2*x;
  const fresh=(i,g)=>{id[i]=top++;q[i].forEach((x,c)=>num(res[c],zig(x-g[c])))},ref=i=>num(refs,top-id[i]);
  let last=[0,0,0,0,0];
  for(let s=0;s<tri.length;s++){if(seen[s])continue;seen[s]=1;
    const [a,b,c]=tri[s];for(const i of [a,b,c]){if(id[i]<0){refs.push(0);fresh(i,last)}else ref(i);last=q[i]}
    stack.push([a,b,c],[b,c,a],[c,a,b]);
    while(stack.length){const [u,v,w]=stack.pop(),t=half.get(v*V+u);
      if(t===undefined||t<0||seen[t]){ops.push(0);continue}
      seen[t]=1;const x=tri[t].find(i=>i!==u&&i!==v),f=stack[stack.length-1];
      if(id[x]<0){ops.push(1);fresh(x,q[u].map((n,c)=>c<3?n+q[v][c]-q[w][c]:n+q[v][c]>>1))}
      else if(f&&f[1]===x)ops.push(2);else{ops.push(3);ref(x)}
      stack.push([u,x,v],[x,v,u])}}
  const bits=[];for(let i=0;i<ops.length;i+=4)bits.push(ops[i]|ops[i+1]<<2|ops[i+2]<<4|ops[i+3]<<6);
  return{V:top,F:tri.length,n:[bits.length,refs.length,...res.map(r=>r.length)],bytes:[...bits,...refs,...res.flat()]}}

(async()=>{await M.ready;const G=OA.Pieces.fine(T),head={},all=[];let sum=0;const N={p:16,r:4,n:4,b:4,q:2,k:2};
  for(const k of 'prnbqk'){const turned=[],free=[];let was=0;
    for(const g of G[k]){was+=(g.index||g.attributes.position).count/3;const p=profile(g);p?turned.push(lathe(p)):free.push(g.type==='ExtrudeGeometry'?crease(g):g)}
    const m=free.length?pack(snap(slim(weld(free),O.KEEP[k]))):{V:0,F:0,n:[0,0,0,0,0,0,0],bytes:[]},t=turned.map(count),f=m.F+t.reduce((a,b)=>a+b,0);
    head[k]=[turned.map(r=>r.flat()),[m.V,m.F,...m.n]];all.push(...m.bytes);sum+=f*N[k];
    console.log(k,'Dreiecke',was,'→',f,'| gedreht',t.join('+'),'('+turned.map(r=>r.length).join('+')+' Zeilen) | frei',m.F,'| Bytes',m.bytes.length)}
  const text=Buffer.from(all).toString('base64'),src=rd('vendor/meshopt/slim.template.js').replace("'{{head}}'",()=>JSON.stringify(head)).replace('{{data}}',()=>text).replace('{{stamp}}',stamp(rd('src/pieces.js')));
  fs.writeFileSync(path.join(R,'src/slim.js'),src);console.log('32 Figuren:',sum,'Dreiecke. src/slim.js',(src.length/1024).toFixed(0)+' KB, gepackt',(require('zlib').gzipSync(src,{level:9}).length/1024).toFixed(0)+' KB')})();
