/*
 * Screen recordings of four Patients app user journeys, each under a minute,
 * each opening with a title card that says what it shows.
 *
 * Usage (preview server on :4174, e.g. `npx vite preview --port 4174`):
 *   node record-journeys.cjs <journey 1-4> <frames-dir>
 *   ./make-video.sh <frames-dir> journey-<n>.mp4
 */
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { installCursor, human, titleCard, caption, startScreencast } = require('./lib/human.cjs');

const TOTAL = 4;

const JOURNEYS = {
  1: {
    title: 'Review a patient',
    summary: 'A practice manager checks on a patient: their card, an episode and its results, then the full record.',
    steps: ['Open Patients and pick a patient', 'Open an episode and a lab result', 'Open the full record', 'Copy a phone number, see more scripts'],
    async run(p, h, cap) {
      await cap(1, 'Open Patients and pick a patient');
      await h.click(p.getByRole('button', { name: 'Patients' }), 300);
      await h.idle(1300);
      await h.click(p.getByRole('navigation', { name: 'Patient cards' }).getByRole('button', { name: /^Jack Thompson/ }), 300);
      await h.idle(700);
      await h.read(p.locator('.pt-node--patient'), 900);
      await h.click(p.getByRole('navigation', { name: 'Patient cards' }).getByRole('button', { name: /^Charlotte Mitchell/ }), 300);
      await h.read(p.locator('.pt-node--patient'), 900);

      await cap(2, 'Open an episode and a lab result');
      await h.click(p.getByRole('button', { name: /^Chest pain admission/ }), 300);
      await h.idle(1100);
      await h.click(p.getByRole('button', { name: 'Lab result: Troponin (repeat). Open' }), 300);
      await h.idle(1200);
      await h.read(p.getByRole('region', { name: 'Result' }), 1400);
      await h.click(p.getByRole('button', { name: 'Back to overview' }), 300);
      await h.idle(900);

      await cap(3, 'Open the full record');
      await h.click(p.getByRole('button', { name: 'Full record' }), 300);
      await h.idle(1200);
      await h.read(p.getByRole('region', { name: 'Name & contact' }), 700);

      await cap(4, 'Copy a phone number, see more scripts');
      await h.click(p.getByRole('button', { name: 'Copy phone: 0412 555 019' }), 1300);
      const scripts = p.getByRole('region', { name: 'Scripts' });
      await h.read(scripts, 500);
      await h.click(scripts.getByRole('button', { name: /^Show \d+ more$/ }), 300);
      await h.read(scripts, 1400);
      await h.click(p.getByRole('button', { name: 'Back to overview' }), 300);
      await h.idle(1500);
    },
  },

  2: {
    title: 'Prescribe safely',
    summary: 'A doctor adds a script. The app checks it against the patient’s allergies before it can be saved.',
    steps: ['Open the record and add a script', 'Get warned about a penicillin allergy', 'Switch to a safe medicine and fill the details', 'Save it to the record'],
    async run(p, h, cap) {
      await cap(1, 'Open the record and add a script');
      await h.click(p.getByRole('button', { name: 'Patients' }), 300);
      await h.idle(1300);
      await h.click(p.getByRole('button', { name: 'Full record' }), 300);
      await h.idle(1100);
      await h.read(p.getByRole('region', { name: 'Scripts' }), 500);
      await h.click(p.getByRole('button', { name: 'Add to Scripts' }), 300);
      const form = p.getByRole('dialog', { name: 'Add a script' });
      await form.waitFor();
      await h.idle(900);

      await cap(2, 'Get warned about a penicillin allergy');
      const med = form.getByLabel('Medicine name');
      await h.click(med, 200);
      await h.type('Amoxicillin');
      await h.idle(400);
      await h.lookAt(form.getByRole('alert'), 1800);
      await h.lookAt(form.getByRole('button', { name: 'Add script' }), 900);

      await cap(3, 'Switch to a safe medicine and fill the details');
      await h.click(med, 200);
      await h.clearField();
      await h.type('Gliclazide', { typoAt: 4 });
      await h.click(form.getByLabel('Strength'), 150);
      await h.type('30 mg');
      await h.hover(form.getByLabel('How often'));
      await h.idle(250);
      await form.getByLabel('How often').selectOption('In the morning');
      await h.idle(400);
      await h.click(form.getByLabel('Quantity'), 150);
      await h.type('60');
      await h.hover(form.getByLabel('Repeats'));
      await h.idle(200);
      await form.getByLabel('Repeats').selectOption('2');
      await h.idle(300);
      await h.click(form.getByLabel('Instructions for the patient'), 150);
      await h.type('Take with breakfast');
      await h.idle(600);

      await cap(4, 'Save it to the record');
      await h.click(form.getByRole('button', { name: 'Add script' }), 300);
      await h.idle(700);
      await h.read(p.getByRole('region', { name: 'Scripts' }), 2200);
    },
  },

  3: {
    title: 'Cara opens a new episode',
    summary: 'Ask Cara, the care minion, in your own words. She reads the record, drafts the episode, and waits for you.',
    steps: ['Ask Cara for a new episode', 'Cara reads the summary and every episode', 'Check her draft and open it', 'See the new episode’s record'],
    async run(p, h, cap) {
      await h.click(p.getByRole('button', { name: 'Patients' }), 300);
      await h.idle(1100);
      await cap(1, 'Ask Cara for a new episode');
      await h.click(p.getByRole('button', { name: /Cara, Care Minion/ }), 300);
      await h.idle(900);
      await h.click(p.getByRole('textbox', { name: 'Message Cara' }), 250);
      const ask = 'Open a new episode for her breathlessness, refer to respiratory';
      await h.type(ask, { typoAt: ask.indexOf('breath') + 3 });
      await h.idle(500);
      await p.keyboard.press('Enter');

      await cap(2, 'Cara reads the summary and every episode');
      await h.idle(400);
      await followScan(p, h);
      const draft = p.getByRole('listitem', { name: /^Draft episode:/ });
      await draft.waitFor({ timeout: 20000 });

      await cap(3, 'Check her draft and open it');
      await h.read(draft, 900);
      await h.click(p.getByRole('button', { name: 'Open episode' }), 300);
      await h.idle(2000);

      await cap(4, 'See the new episode’s record');
      await h.click(draft.getByRole('button', { name: /^Open/ }), 300);
      await h.idle(1000);
      await readSections(p, h);
    },
  },

  4: {
    title: 'Cara adds a touchpoint',
    summary: 'Ask Cara to book a call. She finds the right episode, drafts the touchpoint on the canvas, and adds it when you confirm.',
    steps: ['Ask Cara to book a call', 'Cara finds the right episode', 'Check the draft and add it', 'Open the new touchpoint'],
    async run(p, h, cap) {
      await h.click(p.getByRole('button', { name: 'Patients' }), 300);
      await h.idle(1100);
      await cap(1, 'Ask Cara to book a call');
      await h.click(p.getByRole('button', { name: /Cara, Care Minion/ }), 300);
      await h.idle(900);
      await h.click(p.getByRole('textbox', { name: 'Message Cara' }), 250);
      const ask = 'Call Charlotte about the HbA1c result';
      await h.type(ask, { typoAt: ask.indexOf('about') + 2 });
      await h.idle(500);
      await p.keyboard.press('Enter');

      await cap(2, 'Cara finds the right episode');
      await h.idle(400);
      await followScan(p, h);
      const draft = p.getByRole('listitem', { name: /^Draft touchpoint:/ });
      await draft.waitFor({ timeout: 20000 });
      const ghost = p.getByRole('button', { name: /^Draft by Cara/ });
      if (await ghost.count()) await h.lookAt(ghost, 900);

      await cap(3, 'Check the draft and add it');
      await h.read(draft, 900);
      await h.click(draft.getByRole('button', { name: 'Add touchpoint' }), 300);
      await h.idle(1800);
      await h.lookAt(p.getByRole('button', { name: /^Phone call: Follow-up call/ }), 900);

      await cap(4, 'Open the new touchpoint');
      await h.click(draft.getByRole('button', { name: /^Open/ }), 300);
      await h.idle(1000);
      await readSections(p, h);
    },
  },
};

/** Follow Cara's work on the canvas while she reads every episode. */
async function followScan(p, h) {
  const eocs = p.locator('.pt-node--eoc:not(.is-ghost)');
  const n = Math.min(await eocs.count(), 4);
  for (let i = 0; i < n; i++) {
    const bb = await eocs.nth(i).boundingBox().catch(() => null);
    if (!bb) continue;
    await h.glide(bb.x + bb.width * h.between(0.3, 0.7), bb.y + bb.height * h.between(0.55, 0.8), { speed: 0.8 });
    await h.idle(h.between(250, 450));
  }
}

/** Read a few of the open record's cards. */
async function readSections(p, h) {
  const secs = p.locator('.pt-board .pt-sec');
  for (const i of [0, 2, 3]) {
    const sec = secs.nth(i);
    if (!(await sec.count())) continue;
    await h.read(sec, h.between(500, 800));
  }
  await h.idle(1200);
}

(async () => {
  const n = Number(process.argv[2]);
  const dir = process.argv[3];
  const j = JOURNEYS[n];
  if (!j || !dir) throw new Error('usage: node record-journeys.cjs <1-4> <frames-dir>');

  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await installCursor(p);
  await p.goto('http://localhost:4174/?incoming=0');
  await p.waitForTimeout(1500);
  const h = human(p, { seed: 7 + n });
  await p.mouse.move(760, 640);

  const stop = await startScreencast(p, dir);
  await titleCard(p, { index: n, total: TOTAL, title: j.title, summary: j.summary, steps: j.steps });
  await h.idle(400);
  await j.run(p, h, (i, text) => caption(p, i, text));
  await caption(p, 0, null);
  await h.idle(700);
  const { frames, seconds } = await stop();
  await b.close();
  console.log(`journey ${n}: frames ${frames}, ${seconds.toFixed(1)} s`);
})();
