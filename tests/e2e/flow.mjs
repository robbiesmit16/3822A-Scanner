/**
 * End-to-end check of the whole parent journey against a built site.
 * Usage: BASE_URL=http://localhost:4173/ OUT=./e2e-out node tests/e2e/flow.mjs
 * Needs Playwright with Chromium available.
 */
import { createRequire } from 'node:module';

// CommonJS require so a globally installed Playwright (NODE_PATH) is found too.
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/';
const OUT = process.env.OUT ?? 'e2e-out';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true });
const page = await context.newPage();
const problems = [];
page.on('console', (m) => {
  if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) problems.push(`console: ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
const external = [];
page.on('request', (r) => {
  if (!r.url().startsWith(BASE) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) external.push(r.url());
});

const shot = async (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
const fill = async (path, value) => page.fill(`[data-path="${path}"]`, value);
const next = async () => page.click('button[type=submit]');
const heading = async () => (await page.textContent('h1')).trim();

let pdfPath;
let mailto;
try {
  const q = new URLSearchParams({ activity: 'Annual Camp 2027', location: 'RAF Valley', from: '2027-07-10', to: '2027-07-17' });
  await page.goto(`${BASE}?${q}`);
  await shot('01-start');
  await next();

  // Cadet — try submitting empty first to check validation.
  await next();
  const errCount = await page.locator('.error-summary li').count();
  if (errCount < 5) problems.push(`expected validation errors on empty cadet step, got ${errCount}`);
  await shot('02-cadet-errors');
  await fill('cadet.rank', 'Cpl');
  await fill('cadet.surname', 'Testington');
  await fill('cadet.forenames', 'Sam Alex');
  await fill('cadet.dob', '2012-05-20');
  await fill('cadet.gender', 'Male');
  await fill('cadet.religiousNeeds', 'None');
  await fill('cadet.dietary', 'No nuts – allergy');
  await next();

  if ((await heading()) !== 'Next of kin & contact details') problems.push(`unexpected heading ${await heading()}`);
  await fill('contacts.nokName', 'Jo Testington');
  await fill('contacts.nokRelationship', 'Mother');
  await fill('contacts.homeAddress', '1 Example Street\nDouglas\nIM1 1AA');
  await fill('contacts.mobilePhone', '07624 000000');
  // Email left blank on purpose: it is optional.
  await next();

  await fill('medical.nhsNumber', '943 476 5919');
  await fill('medical.surgery', 'Example Medical Centre');
  await fill('medical.doctorPhone', '01624 111111');
  await fill('medical.doctorAddress', '2 Surgery Road\nDouglas');
  await next();

  await page.check('[data-path="fsm.claim"]');
  await fill('fsm.niNumber', 'ab 12 34 56 c');
  await next();

  await page.check('input[name="hasConditions"][value="yes"]');
  await fill('conditions.0.condition', 'Nut allergy');
  await fill('conditions.0.medications.0.name', 'EpiPen');
  await fill('conditions.0.medications.0.dosage', 'As needed');
  await fill('conditions.0.medications.0.storage', 'Carried by cadet');
  await fill('conditions.0.affectedRoutine', 'Not affected unless exposed to nuts.');
  await fill('conditions.0.affectedStrenuous', 'As above.');
  await page.check('input[data-path="conditions.0.soughtAdvice"][value="no"]');
  await shot('06-health');
  await next();

  // Sign
  await page.check('[data-path="agreed"]');
  await fill('signatureName', 'Jo Testington');
  await page.locator('#signature-canvas').scrollIntoViewIfNeeded();
  const box = await page.locator('#signature-canvas').boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(box.x + 20 + i * 8, box.y + box.height * (0.6 + 0.2 * Math.sin(i / 3)));
  await page.mouse.up();
  await shot('07-sign');
  await next();

  await page.waitForSelector('h1:text-is("Check your answers")', { timeout: 10000 }).catch(() => {});
  if ((await heading()) !== 'Check your answers') problems.push(`expected review, got ${await heading()}`);
  await shot('08-review');
  // Creating the PDF must not need the network: a site update (renamed code files) or lost
  // signal while the form is open must not stop the parent finishing.
  await context.setOffline(true);
  await next();
  await page.waitForSelector('text=Your PDF is ready');
  await shot('09-send');

  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=download]')]);
  pdfPath = `${OUT}/${download.suggestedFilename()}`;
  await download.saveAs(pdfPath);
  mailto = await page.getAttribute('a[href^="mailto:"]', 'href');

  // Going back from the send page and creating the PDF again must still work.
  await page.goBack();
  await page.waitForSelector('h1:text-is("Check your answers")');
  await next();
  await page.waitForSelector('text=Your PDF is ready', { timeout: 15000 });
  const [again] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=download]')]);
  await again.saveAs(`${OUT}/regenerated.pdf`);
  await context.setOffline(false);
} catch (err) {
  await shot('failure').catch(() => {});
  problems.push(`step failed: ${err.message.split('\n')[0]}`);
}

console.log(JSON.stringify({ pdf: pdfPath, mailto, problems, external }, null, 2));
await browser.close();
if (problems.length || external.length) process.exit(1);
