// Kleiner WebDriver-Client für echte andere Browser:  node test/webdriver.js firefox|webkit
// Firefox braucht geckodriver (FIREFOX=/pfad/firefox GECKODRIVER=/pfad/geckodriver), WebKit das Paket webkit2gtk-driver und xvfb.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, serve } from './browser.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = 'element-6066-11e4-a52e-4f735466cecf';
async function connect(
  kind,
  {
    root = ROOT,
    width = 1440,
    height = 900,
    file = false,
    page = file ? 'arcline.html' : 'index.html',
    ready = true,
  } = {},
) {
  const port = 4500 + Math.floor(Math.random() * 3000);
  const env = {
    ...process.env,
    LIBGL_ALWAYS_SOFTWARE: '1',
    WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1',
    GDK_BACKEND: 'x11',
  };
  const kids = [];
  let caps;
  // Beide brauchen für WebGL einen Bildschirm: eigener Xvfb
  const d = `:${100 + Math.floor(Math.random() * 800)}`;
  kids.push(spawn('Xvfb', [d, '-screen', '0', '1600x1200x24'], { stdio: 'ignore' }));
  env.DISPLAY = d;
  await wait(700);
  if (kind === 'webkit') {
    kids.push(spawn('WebKitWebDriver', [`--port=${port}`], { env, stdio: 'ignore' }));
    caps = {
      browserName: 'MiniBrowser',
      'webkitgtk:browserOptions': {
        binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser',
        args: ['--automation'],
      },
    };
  } else {
    kids.push(
      spawn(process.env.GECKODRIVER || 'geckodriver', ['--port', String(port)], {
        env,
        stdio: 'ignore',
      }),
    );
    caps = {
      browserName: 'firefox',
      'moz:firefoxOptions': {
        binary: process.env.FIREFOX,
        args: [],
        prefs: {
          'webgl.force-enabled': true,
          'webgl.disabled': false,
          'security.sandbox.content.level': 0,
          'app.normandy.enabled': false,
          'services.settings.server': 'data:,',
        },
      },
    };
  }
  const call = async (m, p, b) => {
    const r = await fetch(`http://127.0.0.1:${port}${p}`, {
      method: m,
      headers: { 'content-type': 'application/json' },
      body: b === undefined ? undefined : JSON.stringify(b),
    });
    const j = await r.json();
    if (j.value && j.value.error) throw new Error(`${j.value.error}: ${j.value.message}`);
    return j.value;
  };
  const stop = () => {
    for (const k of kids.reverse()) k.kill();
  };
  try {
    let s;
    for (let i = 0; i < 20 && !s; i++) {
      await wait(300);
      try {
        s = await call('POST', '/session', { capabilities: { alwaysMatch: caps } });
      } catch (e) {
        if (!/fetch failed/.test(String(e))) throw e;
      }
    }
    const at = `/session/${s.sessionId}`;
    const srv = await serve(root);
    const url = file
      ? pathToFileURL(path.join(root, page)).href
      : `http://127.0.0.1:${srv.address().port}/${page}`;
    await call('POST', `${at}/timeouts`, { script: 90000, pageLoad: 90000 });
    await call('POST', `${at}/window/rect`, { width, height }).catch(() => {});
    const run = (f, ...a) =>
      call('POST', `${at}/execute/async`, {
        script: `const done=arguments[arguments.length-1];Promise.resolve().then(()=>(${
          f
        })(...[...arguments].slice(0,-1))).then(v=>done({v:v===undefined?null:v}),e=>done({e:String(e)+" | "+(e&&e.stack||"")}))`,
        args: a,
      }).then((r) => {
        if (r.e) throw new Error(r.e);
        return r.v;
      });
    const go = (u) => call('POST', `${at}/url`, { url: u });
    const d = {
      kind,
      url,
      run,
      go,
      call,
      at,
      shot: async (f) => {
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, Buffer.from(await call('GET', `${at}/screenshot`), 'base64'));
      },
      find: async (css) =>
        (await call('POST', `${at}/element`, { using: 'css selector', value: css }))[KEY],
      click: async (css) => call('POST', `${at}/element/${await d.find(css)}/click`, {}),
      type: async (css, t) => call('POST', `${at}/element/${await d.find(css)}/value`, { text: t }),
      // Mausklick an einem Punkt des Fensters
      tap: (x, y) =>
        call('POST', `${at}/actions`, {
          actions: [
            {
              type: 'pointer',
              id: 'm',
              parameters: { pointerType: 'mouse' },
              actions: [
                { type: 'pointerMove', x: Math.round(x), y: Math.round(y) },
                { type: 'pointerDown', button: 0 },
                { type: 'pointerUp', button: 0 },
              ],
            },
          ],
        }),
      close: async () => {
        await call('DELETE', at).catch(() => {});
        srv.close();
        stop();
      },
    };
    await go(url);
    if (ready) await run('()=>Arcline.app.ready');
    return d;
  } catch (e) {
    stop();
    throw e;
  }
}
export { connect };

if (import.meta.filename === process.argv[1]) {
  (async () => {
    const kind = process.argv[2] || 'firefox';
    const d = await connect(kind, { file: process.argv[3] === 'file' });
    try {
      console.log(
        kind,
        JSON.stringify(
          await d.run(
            `()=>{const g=Arcline.app.S.renderer.getContext();return{agent:navigator.userAgent,webgl:g.getParameter(g.VERSION),name:document.querySelector('.card__name').textContent,fonts:[...document.fonts].map(f=>f.family+' '+f.status)}}`,
          ),
        ),
      );
      await new Promise((r) => setTimeout(r, 2500));
      await d.shot(path.join(import.meta.dirname, 'shots', `${kind}.png`));
    } finally {
      await d.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
