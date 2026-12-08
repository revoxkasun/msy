/*
 * Screen recording: Cara opens a new episode of care.
 *
 * Mouse and keyboard are driven to feel like a person is at the desk:
 * - curved (Bezier) paths with ease-in/ease-out, timed by distance (Fitts-like)
 * - aims at a random point inside the target, sometimes overshoots and corrects
 * - small hand tremor and idle drift while waiting
 * - a short hover before each click, and a real press/release gap
 * - typing at an uneven pace, pausing between words, with one corrected typo
 *
 * Usage (preview server on :4174):
 *   node record-cara-episode.cjs <frames-dir>
 * then assemble the frames with make-video.sh.
 */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('fs');

// Seeded RNG so a take can be reproduced.
let seed = Number(process.env.SEED || 7);
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const between = (a, b) => a + (b - a) * rand();
const gauss = (mean, sd) => {
  const u = Math.max(rand(), 1e-9), v = rand();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

(async () => {
  const dir = process.argv[2];
  if (!dir) throw new Error('usage: node record-cara-episode.cjs <frames-dir>');
  fs.mkdirSync(dir, { recursive: true });

  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

  // A visible macOS-style cursor that dips slightly on press, with a soft ripple.
  await p.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const c = document.createElement('div');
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

  await p.goto('http://localhost:4174/?incoming=0');
  await p.waitForTimeout(1500);

  // ---- Human mouse ---------------------------------------------------------
  let pos = { x: 760, y: 640 };
  await p.mouse.move(pos.x, pos.y);

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const bez = (a, c1, c2, d, t) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * d;
  };

  /** Glide along a curved path to (x, y), in real time (one event per ~frame). */
  async function glide(x, y, { speed = 1 } = {}) {
    const from = { ...pos };
    const dx = x - from.x, dy = y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;
    // Fitts-like: longer moves take longer, but not linearly.
    const ms = (220 + 120 * Math.log2(1 + dist / 18)) / speed * between(0.9, 1.15);
    // Bend the path sideways by up to ~18% of its length, on a random side.
    const bend = between(0.06, 0.18) * dist * (rand() < 0.5 ? -1 : 1);
    const nx = -dy / dist, ny = dx / dist;
    const c1 = { x: from.x + dx * between(0.2, 0.35) + nx * bend, y: from.y + dy * between(0.2, 0.35) + ny * bend };
    const c2 = { x: from.x + dx * between(0.65, 0.85) + nx * bend * 0.5, y: from.y + dy * between(0.65, 0.85) + ny * bend * 0.5 };
    // Time-based, so the move takes the planned time even when the page is busy.
    const t0 = Date.now();
    for (;;) {
      const lin = Math.min(1, (Date.now() - t0) / ms);
      const t = ease(lin);
      // Tremor fades out as the hand settles on the target.
      const shake = (1 - t) * 0.9;
      await p.mouse.move(bez(from.x, c1.x, c2.x, x, t) + gauss(0, shake), bez(from.y, c1.y, c2.y, y, t) + gauss(0, shake));
      if (lin >= 1) break;
      await sleep(14);
    }
    await p.mouse.move(x, y);
    pos = { x, y };
  }

  /** Move to a point, sometimes overshooting and correcting like a real hand. */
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

  /** A random point inside an element, biased toward its middle (people don't hit dead centre). */
  async function pointIn(loc) {
    const bb = await loc.boundingBox();
    if (!bb) throw new Error('element not visible');
    const fx = Math.min(0.8, Math.max(0.2, gauss(0.5, 0.12)));
    const fy = Math.min(0.75, Math.max(0.25, gauss(0.5, 0.1)));
    // Long, thin targets (text fields): aim toward the left third.
    const wide = bb.width > bb.height * 6;
    return { x: bb.x + bb.width * (wide ? between(0.15, 0.35) : fx), y: bb.y + bb.height * fy };
  }

  async function click(loc, after = 500) {
    await loc.waitFor({ state: 'visible' });
    const pt = await pointIn(loc);
    await moveTo(pt.x, pt.y);
    await sleep(between(140, 320)); // hover, confirm, click
    await p.mouse.down();
    await sleep(between(70, 130));
    await p.mouse.up();
    await sleep(after);
  }

  /** Drift a few pixels while waiting, like a resting hand. */
  async function idle(ms) {
    const end = Date.now() + ms;
    const home = { ...pos };
    while (Date.now() < end) {
      const left = end - Date.now();
      if (left < 200) { await sleep(left); break; }
      if (rand() < 0.35) {
        await glide(home.x + gauss(0, 6), home.y + gauss(0, 5), { speed: 2.4 });
      }
      await sleep(Math.min(left, between(250, 700)));
    }
  }

  /** Glance at an element: drift toward it without clicking. */
  async function lookAt(loc, wait = 600) {
    const pt = await pointIn(loc);
    await moveTo(pt.x + between(-20, 20), pt.y + between(10, 30));
    await idle(wait);
  }

  // ---- Human keyboard ------------------------------------------------------
  const neighbours = { e: 'r', a: 's', o: 'i', r: 't', n: 'm', i: 'o', s: 'd', t: 'r' };
  async function type(text, { typoAt = -1 } = {}) {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (i === typoAt && neighbours[ch]) {
        await p.keyboard.type(neighbours[ch]);
        await sleep(between(90, 160));
        await p.keyboard.type(text[i + 1] || '');
        await sleep(between(260, 420)); // notice the mistake
        await p.keyboard.press('Backspace');
        await sleep(between(110, 170));
        await p.keyboard.press('Backspace');
        await sleep(between(140, 220));
      }
      await p.keyboard.type(ch);
      let d = gauss(68, 22);
      if (ch === ' ') d += between(30, 110);          // word gap
      if (',.'.includes(ch)) d += between(180, 320);  // finish the clause
      if (rand() < 0.04) d += between(250, 520);      // brief hesitation
      await sleep(Math.max(28, d));
    }
  }

  // ---- Start recording -----------------------------------------------------
  const cdp = await p.context().newCDPSession(p);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const i = frames.length;
    fs.writeFileSync(`${dir}/f${String(i).padStart(5, '0')}.jpg`, Buffer.from(f.data, 'base64'));
    frames.push(f.metadata.timestamp);
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });

  // ---- The scene -----------------------------------------------------------
  await idle(1100);

  // Open Patients from the dock.
  await click(p.getByRole('button', { name: 'Patients' }), 300);
  await idle(1500);

  // Take in the patient card, then the episodes, before asking Cara.
  await lookAt(p.locator('.pt-node--patient').first(), 500).catch(() => {});
  const eocs = p.locator('.pt-node--eoc').first();
  if (await eocs.count()) await lookAt(eocs, 700).catch(() => {});

  // Open Cara.
  await click(p.getByRole('button', { name: /Cara, Care Minion/ }), 400);
  await idle(1100);

  const input = p.getByRole('textbox', { name: 'Message Cara' });
  await click(input, between(250, 400));
  const ask = 'Open a new episode for her breathlessness, refer to respiratory';
  await type(ask, { typoAt: ask.indexOf('breath') + 3 });
  await sleep(between(500, 800));
  await p.keyboard.press('Enter');

  // Follow Cara's work on the canvas while she reads every episode.
  await sleep(500);
  const canvasEocs = p.locator('.pt-node--eoc:not(.is-ghost)');
  const n = Math.min(await canvasEocs.count(), 4);
  for (let i = 0; i < n; i++) {
    const pt = await pointIn(canvasEocs.nth(i)).catch(() => null);
    if (!pt) continue;
    await glide(pt.x + between(-30, 30), pt.y + between(18, 34), { speed: 0.8 });
    await idle(between(250, 450));
  }
  const draft = p.getByRole('listitem', { name: /^Draft episode:/ });
  await draft.waitFor({ timeout: 20000 });

  // Read the draft card from top to bottom.
  const bb = await draft.boundingBox();
  await glide(bb.x + bb.width * 0.55, bb.y + 26, { speed: 0.8 });
  await idle(500);
  await glide(bb.x + bb.width * 0.5, bb.y + bb.height * 0.55, { speed: 0.6 });
  await idle(900);

  await click(p.getByRole('button', { name: 'Open episode' }), 300);
  await idle(2600);

  // Look over at the new episode on the canvas.
  const ghost = p.locator('.pt-node--eoc').first();
  if (await ghost.count()) await lookAt(ghost, 1000).catch(() => {});

  // Open its record and read through it.
  await click(draft.getByRole('button', { name: /^Open/ }), 300);
  await idle(1200);
  const secs = p.locator('.pt-board .pt-sec');
  for (const i of [0, 2, 3]) {
    const sec = secs.nth(i);
    if (!(await sec.count())) continue;
    const r = await sec.boundingBox();
    await glide(r.x + r.width * between(0.3, 0.5), r.y + 40, { speed: 0.8 });
    await idle(350);
    await glide(r.x + r.width * between(0.4, 0.6), r.y + Math.min(r.height * 0.6, 120), { speed: 0.55 });
    await idle(between(600, 900));
  }
  await idle(1400);

  await cdp.send('Page.stopScreencast');
  await p.waitForTimeout(300);
  fs.writeFileSync(`${dir}/times.json`, JSON.stringify(frames));
  await b.close();
  console.log('frames', frames.length, 'seconds', (frames[frames.length - 1] - frames[0]).toFixed(1));
})();
