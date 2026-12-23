// Prüft App-Hülle und Service Worker:  node test/pwa.test.js      Der Server hier verhält sich wie GitHub Pages: Unterordner, ETag, max-age=600, gzip.
const assert=require('assert'),fs=require('fs'),path=require('path'),http=require('http'),zlib=require('zlib'),crypto=require('crypto'),{chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'..'),DIR='/arcline/',ok=(n,x='')=>console.log('ok  '+n+(x?'  ['+x+']':'')),wait=ms=>new Promise(r=>setTimeout(r,ms));
const TYPE={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};

/* --- Dateien --- */
function png(f){const b=fs.readFileSync(path.join(ROOT,f));assert.equal(b.toString('latin1',1,4),'PNG',f);return{w:b.readUInt32BE(16),h:b.readUInt32BE(20),alpha:b[25]>3||b.includes('tRNS'),size:b.length}}
function files(){
  const m=JSON.parse(fs.readFileSync(path.join(ROOT,'manifest.webmanifest'),'utf8')),html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  assert.equal(m.name,'Arcline');assert.equal(m.display,'standalone');assert.equal(m.background_color,'#120d09');assert.equal(m.theme_color,'#120d09');
  for(const u of [m.start_url,m.scope,...m.icons.map(i=>i.src)])assert(!/^(\/|https?:)/.test(u),'nicht relativ: '+u);
  for(const i of m.icons){const p=png(i.src);assert.equal(p.w+'x'+p.h,i.sizes,i.src);if(i.purpose==='maskable')assert(!p.alpha,i.src+' ist durchsichtig')}
  for(const p of ['any','maskable'])for(const s of ['192x192','512x512'])assert(m.icons.some(i=>i.purpose===p&&i.sizes===s),p+' '+s);
  const ios=png('icons/icon-180.png'),og=png('og.png');assert(html.includes('href="icons/icon-180.png"')&&ios.w===180&&ios.h===180&&!ios.alpha,'iOS-Symbol');
  assert(og.w===1200&&og.h===630&&og.size<400*1024,'og.png '+og.size);
  ok('Manifest und Symbole',m.icons.length+' Symbole, og.png '+(og.size/1024).toFixed(0)+' KB')}

/* --- Server --- */
const net={delay:0,stall:0,mark:'',login:false,move:false,log:[]};                              // delay: ms bis zur Antwort, stall: nach halber Seite hängen und nach so vielen ms abbrechen
const server=http.createServer(async(q,r)=>{
  const u=q.url.split('?')[0],name=u.startsWith(DIR)?u.slice(DIR.length)||'index.html':null;
  if(u==='/andere/'){r.writeHead(200,{'content-type':TYPE['.html']});return r.end('<!doctype html><link rel="icon" href="data:,"><title>Andere</title>')}
  if(name==='index.html'&&net.move){r.writeHead(301,{location:'/andere/'});return r.end()}
  if(name==='index.html'&&net.login){r.writeHead(200,{'content-type':TYPE['.html']});return r.end('<!doctype html><title>Anmelden</title>')}
  let b;try{b=fs.readFileSync(path.join(ROOT,name))}catch(e){net.log.push([name||u,404]);r.writeHead(404);return r.end()}
  const page=name==='index.html';if(page){if(net.mark)b=Buffer.from(b.toString('utf8').replace('<head>','<head><meta name="fassung" content="'+net.mark+'">'));await wait(net.delay)}
  const tag='W/"'+crypto.createHash('sha1').update(b).digest('hex').slice(0,16)+'"',head={'content-type':TYPE[path.extname(name)],etag:tag,'cache-control':'max-age=600',vary:'Accept-Encoding'};
  if(q.headers['if-none-match']===tag){net.log.push([name,304]);r.writeHead(304,head);return r.end()}
  net.log.push([name,200]);if(page){b=zlib.gzipSync(b,{level:1});head['content-encoding']='gzip'}
  r.writeHead(200,{...head,'content-length':b.length});if(!page||!net.stall)return r.end(b);
  r.write(b.subarray(0,b.length>>1));await wait(net.stall);r.destroy()});
const sent=()=>{const l=net.log.filter(x=>x[0]==='index.html').map(x=>x[1]).join(' ');net.log=[];return l};

module.exports={server,net,sent,DIR};

/* --- Ablauf --- */
if(require.main===module)(async()=>{
  const began=Date.now();files();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,url=base+DIR;
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try{
    const ctx=await browser.newContext({viewport:{width:560,height:420}}),page=await ctx.newPage(),errors=[];
    page.on('console',m=>{if(['error','warning'].includes(m.type())&&!/GPU stall due to ReadPixels|GL Driver Message/.test(m.text()))errors.push(m.type()+': '+m.text())});page.on('pageerror',e=>errors.push(String(e)));
    // Zwischendurch reicht die Seite ohne 3D, das spart den langsamen Aufbau
    const lean=await ctx.newPage();await lean.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
    const go=async(to=url,on=lean)=>{await on.goto(to,{waitUntil:'domcontentloaded'});
      return on.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return{ms:Math.round(n.responseStart),mark:(document.querySelector('meta[name=fassung]')||{}).content||'',worker:!!navigator.serviceWorker.controller}})};   // ms: bis die Seite kommt

    await page.goto(base+'/andere/');await page.evaluate(async s=>{for(const n of ['fremd','arcline alt '+s,'arcline http://127.0.0.1/anderswo/'])await caches.open(n)},url);   // was schon da war
    await go(url,page);await page.evaluate(async()=>{await OA.app.ready;await navigator.serviceWorker.ready});
    await page.waitForFunction(async s=>!(await caches.keys()).includes('arcline alt '+s),url,{timeout:15000});
    const had=await page.evaluate(async()=>({scope:(await navigator.serviceWorker.getRegistration()).scope,caches:(await caches.keys()).sort()}));
    assert.equal(had.scope,url);assert.deepEqual(had.caches,['fremd','arcline '+url,'arcline http://127.0.0.1/anderswo/'].sort());ok('Registriert, alter Speicher weg, fremde unberührt',had.scope);
    assert.equal(sent(),'200');ok('Erster Besuch lädt die Seite genau einmal');
    const cdp=await ctx.newCDPSession(page),app=await cdp.send('Page.getAppManifest');assert.equal(app.url,url+'manifest.webmanifest');assert.deepEqual(app.errors,[]);assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors,[]);ok('Als App installierbar');

    let v=await go();assert(v.worker);assert.equal(sent(),'304');ok('Zweiter Besuch fragt nur nach',v.ms+' ms');
    net.mark='2';v=await go();assert.equal(v.mark,'2');assert.equal(sent(),'200');ok('Neue Fassung erscheint beim nächsten Aufruf',v.ms+' ms');
    v=await go(url+'index.html?von=link#e4');assert.equal(v.mark,'2');assert.equal(sent(),'304');ok('index.html mit Anhang ist dieselbe Seite');

    net.mark='3';net.delay=3500;v=await go();assert.equal(v.mark,'2');assert(v.ms<3000,'langsames Netz: '+v.ms);ok('Langsames Netz: gespeicherte Seite',v.ms+' ms');
    await wait(net.delay);net.delay=0;v=await go();assert.equal(v.mark,'3');assert.equal(sent(),'200 304');ok('Neue Fassung kam im Hintergrund nach');

    net.mark='4';net.stall=4500;v=await go();assert.equal(v.mark,'3');await wait(800);net.stall=0;net.mark='3';
    v=await go();assert.equal(v.mark,'3');assert.equal(sent(),'200 304');ok('Abgebrochene Übertragung lässt die alte Seite ganz');

    // Eine fremde Seite an dieser Adresse wird gezeigt, aber nie behalten. Einer Umleitung folgt der Browser
    net.login=true;await go();assert.equal(await lean.title(),'Anmelden');net.login=false;
    net.move=true;await go();assert.equal(await lean.title(),'Andere');net.move=false;ok('Anmeldeseite nicht gespeichert, Umleitung befolgt');

    server.close();server.closeAllConnections();
    v=await go(url,page);assert.equal(v.mark,'3');await page.evaluate(()=>OA.app.ready);
    const off=await page.evaluate(async()=>{const {S,P}=OA.app;OA.app.load(['e4','e5','Nf3','Nc6'],4);await OA.app.play('Bc4');await new Promise(r=>setTimeout(r,300));
      const g=document.createElement('canvas').getContext('2d');g.canvas.width=g.canvas.height=32;S.renderer.render(S.scene,S.camera);g.drawImage(S.canvas,0,0,32,32);const d=g.getImageData(0,0,32,32).data;let hell=0;for(let i=0;i<d.length;i+=4)if(d[i]>90)hell++;
      return{name:document.querySelector('.card__name').textContent,figur:!!P.at('c4'),grade:(OA.app.E.ratings(OA.app.state.line)[4]||{}).grade,text:document.querySelector('#card').innerText.replace(/\s+/g,' '),hell}});
    assert.equal(off.name,'Italian Game');assert(off.figur&&off.hell>40,'Brett '+off.hell);assert(/best|good/.test(off.grade)&&/Best move|Good move/.test(off.text),JSON.stringify(off));
    ok('Ohne Netz: Brett und Bewertung',off.name+', '+off.grade);
    // auch die Engine steckt in der Seite: eine Stellung neben der Karte
    await page.evaluate(()=>OA.app.load(['a4','h5','a5','h4']));await page.waitForFunction(()=>OA.app.E.ratings(OA.app.state.line).every(Boolean),null,{timeout:30000});ok('Ohne Netz: Stockfish rechnet');
    assert.deepEqual(errors,[]);ok('Konsole leer',((Date.now()-began)/1000).toFixed(0)+' s')
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
