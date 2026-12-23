// Alle Prüfungen, höchstens drei zugleich:  node test/all.js      Auf GitHub (CI) eine nach der anderen, dort zeichnet ein schwacher Rechner ohne Grafikkarte
const {spawn}=require('child_process'),path=require('path'),fs=require('fs');
const parts=fs.readFileSync(path.join(__dirname,'e2e.js'),'utf8').match(/\[([a-z|]+)\]/)[1].split('|');
const jobs=[...fs.readdirSync(__dirname).filter(f=>f.endsWith('.test.js')).map(f=>[f]),...parts.map(p=>['e2e.js',p])];
let bad=0,i=0;
const next=()=>new Promise(done=>{const j=jobs[i++];if(!j)return done();const t=Date.now(),k=spawn(process.execPath,[path.join(__dirname,j[0]),...j.slice(1)]);let out='';
  k.stdout.on('data',d=>out+=d);k.stderr.on('data',d=>out+=d);
  k.on('close',c=>{if(c)bad++;console.log((c?'FEHLER  ':'ok      ')+j.join(' ')+'  '+((Date.now()-t)/1000).toFixed(0)+' s'+(c?'\n'+out:''));next().then(done)})});
Promise.all(process.env.CI?[next()]:[next(),next(),next()]).then(()=>{console.log(bad?bad+' fehlgeschlagen':'alles bestanden');process.exit(bad?1:0)});
