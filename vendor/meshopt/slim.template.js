/* Vorgerechnete, vereinfachte Figuren. Erzeugt von vendor/meshopt/bake.js aus buildPieceGeometries, nicht von Hand ändern. → OA.Slim */
(function(OA){'use strict';
const STAMP='{{stamp}}',HEAD='{{head}}',
  DATA='{{data}}';
const STEP=8192,OCT=1023,FINE=1e4;

// Drehteil aus Zeilen [Radius, Höhe, Winkel der Normale, Ecken im Ring]; zwei Ringe greifen wie ein Reissverschluss ineinander
const unit={},ring=n=>unit[n]||(unit[n]=Array.from({length:n},(_,i)=>[Math.sin(i/n*Math.PI*2),Math.cos(i/n*Math.PI*2)]));
function turn(rows,pos,nor,idx){let low=null;
  for(let k=0;k<rows.length;k+=4){const r=rows[k]/FINE,y=rows[k+1]/FINE,a=rows[k+2]/1000,n=rows[k+3],at=pos.length/3,c=Math.cos(a),s=Math.sin(a);
    for(const [x,z] of ring(n)){pos.push(x*r,y,z*r);nor.push(x*c,s,z*c)}
    if(low&&(low.r!==r||low.y!==y)){const A=i=>low.at+i%low.n,B=i=>at+i%n,p=low.n>1?low.n:0,q=n>1?n:0;
      for(let i=0,j=0;i<p||j<q;)if(j>=q||i<p&&(i+1)*q<=(j+1)*p)idx.push(A(i),A(++i),B(j));else idx.push(A(i),B(j+1),B(j++))}
    low={r,y,n,at}}}

// Freie Form: Gegenstück zu pack() in bake.js
function unpack(bin,at,[V,F,...len],pos,nor,idx){
  const base=pos.length/3,bits=at,q=[0,1,2,3,4].map(()=>new Int32Array(V)),st=new Int32Array(F*6+9);let sp=0,top=0,o=0,n=0,l=-1;at+=len[0];
  const [ref,...res]=len.slice(1).map(size=>{let p=at;at+=size;return()=>{let x=0,k=0,b;do{b=bin[p++];x|=(b&127)<<k;k+=7}while(b>127);return x}});
  const push=(a,b,c)=>{st[sp++]=a;st[sp++]=b;st[sp++]=c},face=(a,b,c)=>{idx.push(base+a,base+b,base+c);n++},add=(c,g)=>{const z=res[c]();q[c][top]=g+(z&1?-(z+1)/2:z/2)};
  const first=()=>{const r=ref();if(r)return l=top-r;for(let c=0;c<5;c++)add(c,l<0?0:q[c][l]);return l=top++};
  while(n<F){
    if(!sp){const a=first(),b=first(),c=first();face(a,b,c);push(a,b,c);push(b,c,a);push(c,a,b);continue}
    const w=st[--sp],v=st[--sp],u=st[--sp],op=bin[bits+(o>>2)]>>(o&3)*2&3;o++;if(!op)continue;let x;
    if(op===1){for(let c=0;c<5;c++)add(c,c<3?q[c][u]+q[c][v]-q[c][w]:q[c][u]+q[c][v]>>1);x=top++}else x=op===2?st[sp-2]:top-ref();
    face(v,u,x);push(u,x,v);push(x,v,u)}
  for(let i=0;i<V;i++){pos.push(q[0][i]/STEP,q[1][i]/STEP,q[2][i]/STEP);
    let x=q[3][i]/OCT,z=q[4][i]/OCT;const y=1-Math.abs(x)-Math.abs(z);if(y<0){const t=x;x=(1-Math.abs(z))*(x<0?-1:1);z=(1-Math.abs(t))*(z<0?-1:1)}
    const h=Math.hypot(x,y,z);nor.push(x/h,y/h,z/h)}
  return at}

// → {p:[Geometrie], r:…}: je Figur ein einziges Netz
function read(T){
  const s=atob(DATA),bin=new Uint8Array(s.length),G={};for(let i=0;i<s.length;i++)bin[i]=s.charCodeAt(i);
  let at=0;for(const k in HEAD){const [turned,free]=HEAD[k],pos=[],nor=[],idx=[];
    for(const rows of turned)turn(rows,pos,nor,idx);
    at=unpack(bin,at,free,pos,nor,idx);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx);G[k]=[g]}
  return G}
OA.Slim={read,STAMP};
})(window.OA=window.OA||{});
