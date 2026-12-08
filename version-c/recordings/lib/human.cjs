/*
 * Human-like mouse and keyboard for screen recordings, plus a title card and
 * step captions. Used by record-journeys.cjs.
 *
 * - curved (Bezier) paths with ease-in/ease-out, timed by distance (Fitts-like)
 * - aims at a random point inside the target, sometimes overshoots and corrects
 * - small hand tremor and idle drift while waiting
 * - a short hover before each click, and a real press/release gap
 * - typing at an uneven pace, pausing between words, with optional typos
 */
const fs = require('fs');

const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

function rng(seed) {
  let s = seed >>> 0;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const between = (a, b) => a + (b - a) * rand();
  const gauss = (mean, sd) => {
    const u = Math.max(rand(), 1e-9), v = rand();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  return { rand, between, gauss };
}

/** A visible cursor that dips on press, with a soft ripple. Call before page.goto. */
async function installCursor(page) {
  await page.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const c = document.createElement('div');
      c.id = 'rec-cursor';
      c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.3-6.6L5 20z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
      Object.assign(c.style, { position: 'fixed', left: '-40px', top: '-40px', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-3px,-2px)', transition: 'transform 90ms ease', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.35))' });
      document.body.appendChild(c);
      document.addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
      document.addEventListener('mousedown', (e) => {
        c.style.transform = 'translate(-3px,-2px) scale(.88)';
        const r = document.createElement('div');
        Object.assign(r.style, { position: 'fixed', left: e.clientX - 16 + 'px', top: e.clientY - 16 + 'px', width: '32px', height: '32px', borderRadius: '50%', background: 'rgba(0,144,255,.18)', border: '1.5px solid rgba(0,144,255,.5)', zIndex: 2147483646, pointerEvents: 'none', transition: 'transform .4s ease-out, opacity .4s ease-out', transform: 'scale(.4)', opacity: '1' });
        document.body.appendChild(r);
        requestAnimationFrame(() => { r.style.transform = 'scale(1.25)'; r.style.opacity = '0'; });
        setTimeout(() => r.remove(), 450);
      }, true);
      document.addEventListener('mouseup', () => { c.style.transform = 'translate(-3px,-2px)'; }, true);
    });
  });
}

function human(page, { seed = 7, start = { x: 760, y: 640 } } = {}) {
  const { rand, between, gauss } = rng(seed);
  let pos = { ...start };

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const bez = (a, c1, c2, d, t) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * d;
  };

  /** Glide along a curved path; time-based, so it keeps its pace even when the page is busy. */
  async function glide(x, y, { speed = 1 } = {}) {
    const from = { ...pos };
    const dx = x - from.x, dy = y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;
    const ms = ((220 + 120 * Math.log2(1 + dist / 18)) / speed) * between(0.9, 1.15);
    const bend = between(0.06, 0.18) * dist * (rand() < 0.5 ? -1 : 1);
    const nx = -dy / dist, ny = dx / dist;
    const c1 = { x: from.x + dx * between(0.2, 0.35) + nx * bend, y: from.y + dy * between(0.2, 0.35) + ny * bend };
    const c2 = { x: from.x + dx * between(0.65, 0.85) + nx * bend * 0.5, y: from.y + dy * between(0.65, 0.85) + ny * bend * 0.5 };
    const t0 = Date.now();
    for (;;) {
      const lin = Math.min(1, (Date.now() - t0) / ms);
      const t = ease(lin);
      const shake = (1 - t) * 0.9;
      await page.mouse.move(bez(from.x, c1.x, c2.x, x, t) + gauss(0, shake), bez(from.y, c1.y, c2.y, y, t) + gauss(0, shake));
      if (lin >= 1) break;
      await sleep(14);
    }
    pos = { x, y };
  }

  async function moveTo(x, y) {
    const dist = Math.hypot(x - pos.x, y - pos.y);
    if (dist > 220 && rand() < 0.45) {
      const k = between(0.04, 0.08);
      await glide(x + (x - pos.x) * k, y + (y - pos.y) * k);
      await sleep(between(40, 90));
      await glide(x, y, { speed: 1.6 });
    } else {
      await glide(x, y);
    }
  }

  async function pointIn(loc) {
    await loc.waitFor({ state: 'visible' });
    const bb = await loc.boundingBox();
    if (!bb) throw new Error('element not visible');
    const fx = Math.min(0.8, Math.max(0.2, gauss(0.5, 0.12)));
    const fy = Math.min(0.75, Math.max(0.25, gauss(0.5, 0.1)));
    const wide = bb.width > bb.height * 6;
    return { x: bb.x + bb.width * (wide ? between(0.15, 0.35) : fx), y: bb.y + bb.height * fy };
  }

  async function hover(loc) {
    const pt = await pointIn(loc);
    await moveTo(pt.x, pt.y);
  }

  async function click(loc, after = 500) {
    await hover(loc);
    await sleep(between(140, 320));
    await page.mouse.down();
    await sleep(between(70, 130));
    await page.mouse.up();
    await sleep(after);
  }

  async function idle(ms) {
    const end = Date.now() + ms;
    const home = { ...pos };
    while (Date.now() < end) {
      const left = end - Date.now();
      if (left < 200) { await sleep(left); break; }
      if (rand() < 0.35) await glide(home.x + gauss(0, 6), home.y + gauss(0, 5), { speed: 2.4 });
      await sleep(Math.min(left, between(250, 700)));
    }
  }

  /** Drift toward an element without clicking, like reading it. */
  async function lookAt(loc, wait = 600) {
    const pt = await pointIn(loc);
    await moveTo(pt.x + between(-20, 20), pt.y + between(6, 20));
    await idle(wait);
  }

  /** Read down a block: start near its top, drift to its middle. */
  async function read(loc, wait = 700) {
    await loc.waitFor({ state: 'visible' });
    const r = await loc.boundingBox();
    await glide(r.x + r.width * between(0.3, 0.5), r.y + Math.min(30, r.height * 0.3), { speed: 0.8 });
    await idle(250);
    await glide(r.x + r.width * between(0.4, 0.6), r.y + Math.min(r.height * 0.6, 140), { speed: 0.55 });
    await idle(wait);
  }

  const neighbours = { e: 'r', a: 's', o: 'i', r: 't', n: 'm', i: 'o', s: 'd', t: 'r', l: 'k', c: 'v' };
  async function type(text, { typoAt = -1 } = {}) {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (i === typoAt && neighbours[ch.toLowerCase()]) {
        await page.keyboard.type(neighbours[ch.toLowerCase()]);
        await sleep(between(90, 160));
        if (text[i + 1]) await page.keyboard.type(text[i + 1]);
        await sleep(between(260, 420));
        await page.keyboard.press('Backspace');
        await sleep(between(110, 170));
        if (text[i + 1]) await page.keyboard.press('Backspace');
        await sleep(between(140, 220));
      }
      await page.keyboard.type(ch);
      let d = gauss(68, 22);
      if (ch === ' ') d += between(30, 110);
      if (',.'.includes(ch)) d += between(180, 320);
      if (rand() < 0.04) d += between(250, 520);
      await sleep(Math.max(28, d));
    }
  }

  /** Select everything in the focused field and delete it, like a person would. */
  async function clearField() {
    await page.keyboard.press('Control+A');
    await sleep(between(180, 280));
    await page.keyboard.press('Backspace');
    await sleep(between(200, 320));
  }

  return { glide, moveTo, hover, click, idle, lookAt, read, type, clearField, between, get pos() { return pos; } };
}

/* ---------------- Title card and captions ---------------- */

/** A full-screen card that says what this journey shows. Fades out after `ms`. */
async function titleCard(page, { index, total, title, summary, steps }, ms = 4800) {
  await page.evaluate(({ index, total, title, summary, steps, ms }) => {
    const el = document.createElement('div');
    el.id = 'rec-title';
    el.innerHTML = `
      <div class="k">User journey ${index} of ${total}</div>
      <h1>${title}</h1>
      <p>${summary}</p>
      <ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>`;
    const css = document.createElement('style');
    css.textContent = `
      #rec-title { position: fixed; inset: 0; z-index: 2147483640; display: flex; flex-direction: column; justify-content: center; padding: 0 0 0 160px;
        background: radial-gradient(1200px 700px at 20% 30%, rgba(138,90,253,.55), transparent 60%), radial-gradient(900px 600px at 90% 90%, rgba(0,144,255,.35), transparent 60%), rgba(12,12,24,.86);
        backdrop-filter: blur(18px); color: #fff; font-family: Inter, -apple-system, system-ui, sans-serif; pointer-events: none;
        opacity: 0; transition: opacity .5s ease; }
      #rec-title.in { opacity: 1; }
      #rec-title .k { font-size: 16px; font-weight: 600; letter-spacing: .14em; text-transform: uppercase; color: #ccb9fc; }
      #rec-title h1 { margin: 14px 0 12px; font-size: 56px; font-weight: 600; letter-spacing: -.02em; }
      #rec-title p { margin: 0 0 30px; max-width: 760px; font-size: 22px; line-height: 1.45; color: rgba(255,255,255,.78); }
      #rec-title ol { margin: 0; padding: 0; list-style: none; counter-reset: s; display: grid; gap: 12px; }
      #rec-title li { counter-increment: s; display: flex; align-items: center; gap: 14px; font-size: 20px; color: rgba(255,255,255,.92);
        opacity: 0; transform: translateY(6px); transition: opacity .4s ease, transform .4s ease; }
      #rec-title.in li { opacity: 1; transform: none; }
      #rec-title li::before { content: counter(s); display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%;
        background: rgba(255,255,255,.14); font-size: 15px; font-weight: 600; }
      ${steps.map((_, i) => `#rec-title li:nth-child(${i + 1}) { transition-delay: ${0.35 + i * 0.18}s; }`).join('\n')}
      #rec-cap { position: fixed; left: 50%; top: 46px; z-index: 2147483639; transform: translate(-50%, -8px); padding: 10px 18px 10px 14px;
        display: flex; align-items: center; gap: 10px; border-radius: 999px; background: rgba(16,16,28,.82); backdrop-filter: blur(10px);
        color: #fff; font: 500 16px/1 Inter, -apple-system, system-ui, sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,.25);
        opacity: 0; transition: opacity .35s ease, transform .35s ease; pointer-events: none; white-space: nowrap; }
      #rec-cap.in { opacity: 1; transform: translate(-50%, 0); }
      #rec-cap b { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: #8a5afd; font-size: 13px; }`;
    document.head.appendChild(css);
    document.body.appendChild(el);
    const cursor = document.getElementById('rec-cursor');
    if (cursor) cursor.style.visibility = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
    setTimeout(() => el.classList.remove('in'), ms - 500);
    setTimeout(() => { el.remove(); if (cursor) cursor.style.visibility = ''; }, ms);
  }, { index, total, title, summary, steps, ms });
  await sleep(ms);
}

/** A step caption at the bottom of the screen. Pass null to hide it. */
async function caption(page, n, text) {
  await page.evaluate(({ n, text }) => {
    let el = document.getElementById('rec-cap');
    if (!el) {
      el = document.createElement('div');
      el.id = 'rec-cap';
      document.body.appendChild(el);
    }
    if (text == null) { el.classList.remove('in'); return; }
    const show = () => { el.innerHTML = `<b>${n}</b>${text}`; el.classList.add('in'); };
    if (el.classList.contains('in')) { el.classList.remove('in'); setTimeout(show, 260); } else show();
  }, { n, text });
}

/* ---------------- Screencast ---------------- */

async function startScreencast(page, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const i = frames.length;
    fs.writeFileSync(`${dir}/f${String(i).padStart(5, '0')}.jpg`, Buffer.from(f.data, 'base64'));
    frames.push(f.metadata.timestamp);
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });
  return async () => {
    await cdp.send('Page.stopScreencast');
    await sleep(300);
    fs.writeFileSync(`${dir}/times.json`, JSON.stringify(frames));
    return { frames: frames.length, seconds: frames.length ? frames[frames.length - 1] - frames[0] : 0 };
  };
}

module.exports = { sleep, installCursor, human, titleCard, caption, startScreencast };
