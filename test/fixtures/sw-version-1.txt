/* Offline nutzbar, ohne je eine alte Fassung festzuhalten.
   Seite: Zuerst wird der Server gefragt, ob die gespeicherte Fassung noch gilt (If-None-Match). Meist antwortet er «304» mit ein paar Bytes,
   dann kommen die 4 MB aus dem Speicher. Gibt es eine neue Fassung, wird sie geladen, gezeigt und ersetzt die alte. Antwortet das Netz nicht
   rechtzeitig, zeigt der Worker die gespeicherte Seite und lädt die neue im Hintergrund fertig: spätestens beim nächsten Aufruf ist sie da.
   Darum braucht es keine Versionsnummer: Es gibt genau einen Speicher, und sein Inhalt wird ersetzt statt gestapelt. */
'use strict';
const SCOPE=self.registration.scope,OWN='arcline ',CACHE=OWN+SCOPE,PAGE=SCOPE;      // Der Ursprung gehört auch anderen Seiten, darum der Ordner im Namen
const EXTRA=/^(manifest\.webmanifest|icons\/[\w-]+\.png)$/;
const ANSWER=1500,LOAD=4000;                                                             // ms bis zur Antwort des Servers und bis eine neue Fassung ganz da sein muss
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const good=(r,type)=>r.status===200&&!r.redirected&&(r.headers.get('content-type')||'').includes(type);
const store=async(key,r)=>{const c=await caches.open(CACHE);await c.put(key,r.clone());return r};   // kehrt erst zurück, wenn alles da ist. Bricht das Laden ab, bleibt das Alte stehen
// Nur die eigene, ganze Seite kommt in den Speicher. Anderes (Anmeldeseite eines WLAN, neue Seite an dieser Adresse) wird gezeigt, aber nicht behalten.
// Null heisst: Die Antwort ist nicht ganz angekommen. Ist der Speicher voll, gilt trotzdem die neue Fassung aus dem Netz
async function take(r){const t=await r.clone().text();
  if(!/^\s*<!doctype html>\s*<!-- Arcline\b/i.test(t))return r;
  if(!/<\/html>\s*$/i.test(t))return null;
  await store(PAGE,r).catch(()=>{});return r}
const stored=key=>caches.open(CACHE).then(c=>c.match(key,{ignoreVary:true}));

// Erster Besuch: Die Seite liegt schon im Zwischenspeicher des Browsers, von dort übernehmen statt noch einmal laden
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil((async()=>{
  if(!await stored(PAGE)){
    const open=(await self.clients.matchAll({includeUncontrolled:true,type:'window'})).map(c=>c.url.split('#')[0]).find(isPage)||PAGE;
    const r=await fetch(open,{cache:'force-cache'});if(!good(r,'text/html'))throw new Error('Seite '+r.status);await take(r)}
  await fetch(SCOPE+'manifest.webmanifest').then(r=>good(r,'manifest')&&store(r.url,r)).catch(()=>{})})())});

self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(all=>Promise.all(all.filter(n=>n.startsWith(OWN)&&n.endsWith(' '+SCOPE)&&n!==CACHE).map(n=>caches.delete(n))))));

function isPage(url){const u=new URL(url);return[SCOPE,SCOPE+'index.html'].includes(u.origin+u.pathname)}
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET'||!q.url.startsWith(SCOPE))return;
  if(q.mode==='navigate'){if(isPage(q.url))e.respondWith(page(e))}
  else if(EXTRA.test(q.url.slice(SCOPE.length)))e.respondWith(extra(e))});

async function page(e){
  const old=await stored(PAGE).catch(()=>null);
  if(!old)return fetch(e.request).then(r=>{if(good(r,'text/html'))e.waitUntil(take(r.clone()).catch(()=>{}));return r});
  const tag=old.headers.get('etag'),date=old.headers.get('last-modified');
  const ask=fetch(PAGE,{cache:'no-store',redirect:'manual',headers:tag?{'If-None-Match':tag}:date?{'If-Modified-Since':date}:{}});
  // Eine Umleitung (die Seite ist umgezogen) geht an den Browser, der folgt ihr
  const fresh=ask.then(r=>r.type==='opaqueredirect'?r:r.status!==304&&good(r,'text/html')?take(r):null).catch(()=>null);     // null: Das Alte gilt noch, oder es kam nichts Brauchbares
  e.waitUntil(fresh);
  const head=await Promise.race([ask.then(()=>true,()=>false),wait(ANSWER)]);
  return head&&await Promise.race([fresh,wait(LOAD-ANSWER)])||old}

// Manifest und Symbole: Sie sind klein und ändern sich selten. Netz zuerst, sonst der Speicher
async function extra(e){const key=e.request.url;
  const fresh=fetch(e.request).then(r=>good(r,key.endsWith('.png')?'image/png':'manifest')?store(key,r).catch(()=>r):r),old=()=>stored(key);
  e.waitUntil(fresh.catch(()=>{}));
  return Promise.race([fresh,wait(ANSWER).then(old).then(r=>r||fresh)]).catch(async x=>{const r=await old();if(r)return r;throw x})}
