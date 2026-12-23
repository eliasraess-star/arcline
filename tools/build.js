// Setzt alles zu einer einzigen index.html zusammen:  node tools/build.js
const fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'..'),raw=f=>fs.readFileSync(path.join(R,f)),rd=f=>raw(f).toString('utf8').trim();
const URL='https://eliasraess-star.github.io/arcline/';           // nur für die Vorschau geteilter Links
const MODULES=['data','library','scene','slim','pieces','routes','postcard','engine','sound','ceiling','ui','main'];
const js=MODULES.map(m=>'/* ==== '+m+'.js ==== */\n'+rd('src/'+m+'.js')).join('\n\n'),css=rd('src/style.css');
const three=rd('vendor/three/three.min.js'),chess=rd('vendor/chess.js'),atlas=rd('data/atlas.json'),evals=rd('data/evals.json');
// MIT, OFL und GPL verlangen, dass ihr Text mitreist. Die Seite wird auch einzeln weitergegeben, darum steckt er darin
const licences=[['Arcline and Stockfish: GPL-3.0','LICENSE'],['three.js: MIT','vendor/three/LICENSE'],['Newsreader: OFL-1.1','vendor/fonts/Newsreader-OFL.txt'],['Instrument Sans: OFL-1.1','vendor/fonts/InstrumentSans-OFL.txt']].map(([n,f])=>'==== '+n+' ====\n\n'+rd(f)).join('\n\n\n');
const fish=rd('vendor/stockfish/stockfish-19-lite-single.js'),wasm=raw('vendor/stockfish/stockfish-19-lite-single.wasm').toString('base64');
// Schriften, auf die gebrauchten Zeichen gekürzt (vendor/fonts/README.md)
const face=(family,file,style,weight,range)=>`@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${raw('vendor/fonts/'+file).toString('base64')}) format("woff2")${range?';unicode-range:'+range:''}}`;
const fonts=[face('Instrument Sans','instrument-sans.woff2','normal','400 700'),
  face('Newsreader','newsreader-italic.woff2','italic','200 800','U+0000-00FF,U+2000-22FF'),face('Newsreader','newsreader-italic-ext.woff2','italic','200 800','U+0100-017F')].join('\n');

for(const [n,s] of [['Module',js],['three.js',three],['chess.js',chess],['atlas.json',atlas],['evals.json',evals],['Stockfish',fish],['Lizenzen',licences]])if(/<\/script|<!--/i.test(s))throw new Error(n+' enthält ein verbotenes Tag');
if(/<\/style/i.test(css))throw new Error('style.css enthält </style');
for(const [n,s,mark] of [['chess.js',chess,'Redistribution and use'],['three.js',three,'SPDX-License-Identifier: MIT'],['Stockfish',fish,'License: GPLv3']])if(!s.includes(mark))throw new Error('Lizenzhinweis fehlt: '+n);
if(!rd('src/slim.js').includes("STAMP='"+require('../vendor/meshopt/stamp')(rd('src/pieces.js'))+"'"))throw new Error('src/slim.js ist veraltet: node vendor/meshopt/bake.js');
JSON.parse(atlas);JSON.parse(evals);
new Function(js);new Function(chess);
let out=rd('src/template.html').split('{{url}}').join(URL);
for(const [k,v] of [['/*{{fonts}}*/',fonts],['/*{{style.css}}*/',css],['{{atlas.json}}',atlas],['{{evals.json}}',evals],['/*{{three.js}}*/',three],['/*{{chess.js}}*/',chess],['/*{{modules}}*/',js],['{{licences}}',licences],['{{engine.js}}',fish],['{{engine.wasm}}',wasm]]){
  if(out.split(k).length!==2)throw new Error('Platzhalter '+k);out=out.replace(k,()=>v)}
const remote=out.replace(three,'').replace(fish,'').match(/(src|href)=["']https?:[^"']+/g);if(remote)throw new Error('lädt von aussen: '+remote.join(' '));
fs.writeFileSync(path.join(R,'index.html'),out+'\n');
console.log('index.html',(Buffer.byteLength(out)/1024).toFixed(0)+' KB');
