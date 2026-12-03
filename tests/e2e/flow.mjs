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
const fillDate = async (path, iso) => {
  const [y, m, d] = iso.split('-');
  // Type like a person would: the cursor moves on by itself once day and month are full.
  await page.click(`[data-path="${path}"][data-datepart="day"]`);
  await page.keyboard.type(`${d}${m}${y}`);
};
const check = async (path, value) => page.check(`input[data-path="${path}"][value="${value}"]`);

async function sign(who, forename, surname) {
  await page.check(`[data-path="sig.${who}.agreed"]`);
  await fill(`sig.${who}.forename`, forename);
  await fill(`sig.${who}.surname`, surname);
  const canvas = page.locator(`#signature-canvas-${who}`);
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 30; i++) await page.mouse.move(box.x + 20 + i * 8, box.y + box.height * (0.6 + 0.2 * Math.sin(i / 3)));
  await page.mouse.up();
}

let pdfPath;
let mailto;
let pdf3822;
let pdfTg22;
try {
  // The chooser shows when there's nothing in the link.
  await page.goto(BASE);
  if ((await page.locator('a.choice').count()) !== 4) problems.push('chooser should offer four forms');
  await shot('00-chooser');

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
  await fillDate('cadet.dob', '2012-05-20');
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
  // Picking a practice fills in its details.
  await page.selectOption('[data-path="medical.practice"]', 'peel');
  await page.waitForFunction(() => document.querySelector('[data-path="medical.surgery"]')?.value === 'Peel Medical Centre');
  if ((await page.inputValue('[data-path="medical.doctorPhone"]')) !== '01624 686968') problems.push('practice phone not filled in');
  await fill('medical.doctorName', 'Dr T Anand');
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
  await sign('parent', 'Jo', 'Testington');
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

// ---------------------------------------------------------------------------
// 3822A + 3822H joining journey: cadet aged 16, so parent and cadet both sign.
// ---------------------------------------------------------------------------
try {
  await page.goto(`${BASE}?form=3822a`);
  if ((await heading()) !== 'Joining the RAF Air Cadets') problems.push(`3822: unexpected start ${await heading()}`);
  await next();
  const dob = new Date();
  dob.setFullYear(dob.getFullYear() - 16, dob.getMonth(), dob.getDate() - 30);
  await fill('cadet.fullName', 'Sam Alex Testington');
  await fillDate('cadet.dob', dob.toISOString().slice(0, 10));
  await check('cadet.gender', 'other');
  await fill('cadet.genderOther', 'Non-binary');
  await check('cadet.pronoun', 'they');
  await page.selectOption('[data-path="cadet.ethnicity"]', 'white_british');
  await next();

  await check('cadet.externalAgency', 'no');
  await page.check('[data-path="cadet.youth.sas"]');
  await next();

  await fill('cadet.address.property', '1');
  await fill('cadet.address.street', 'Example Street');
  await fill('cadet.address.town', 'Douglas');
  await fill('cadet.address.postcode', 'im1 1aa');
  await fill('cadet.mobile', '07624 000000');
  await fill('cadet.email1', 'cadet@example.com');
  await next();

  await check('nok.hasPR', 'yes');
  await fill('nok.title', 'Mrs');
  await fill('nok.fullName', 'Jo Testington');
  await fill('nok.relationship', 'Mother');
  await fill('nok.mobile', '07624 111111');
  await next();

  await check('extra.include', 'no');
  await next();

  for (const k of ['photo', 'fly1', 'fly2', 'fly3', 'fly4', 'lfmt', 'phys', 'lowerRisk', 'medInform', 'transport']) await check(`consents.${k}`, 'yes');
  await shot('3822-consents');
  await next();

  await check('hasMedical', 'yes');
  await check('consents.medicalTreatment', 'yes');
  await next();

  if ((await heading()) !== 'Medical conditions') problems.push(`3822: expected conditions, got ${await heading()}`);
  await page.check('[data-path="health.conditions.asthma"]');
  await check('health.ehc', 'no');
  await fill('health.details.0.name', 'Asthma');
  await check('health.details.0.severity', 'mild');
  await check('health.details.0.soughtAdvice', 'yes');
  await fill('health.details.0.routine', 'Not affected.');
  await fill('health.details.0.strenuous', 'May need inhaler.');
  await fill('health.details.0.control', 'Yes, with inhaler.');
  await fill('health.details.0.medName', 'Salbutamol inhaler');
  await next();

  await page.check('[data-path="health.allergies.nut.has"]');
  await check('health.allergies.nut.auto', 'yes');
  await check('health.allergies.nut.severity', 'severe');
  await page.check('[data-path="health.diet.vegetarian"]');
  await next();

  await check('additional.schoolChoice', 'qe2');
  await check('consents.contactShare', 'yes');
  await next();

  if ((await page.locator('canvas[data-signer]').count()) !== 2) problems.push('3822: a 16-year-old joining with a 3822H needs two signatures');
  await sign('parent', 'Jo', 'Testington');
  await sign('cadet', 'Sam', 'Testington');
  await shot('3822-sign');
  await next();
  await page.waitForSelector('h1:text-is("Check your answers")', { timeout: 10000 });
  await shot('3822-review');
  await next();
  await page.waitForSelector('text=Your PDF is ready', { timeout: 15000 });
  const [d3822] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=download]')]);
  pdf3822 = `${OUT}/${d3822.suggestedFilename()}`;
  await d3822.saveAs(pdf3822);
} catch (err) {
  await shot('failure-3822').catch(() => {});
  problems.push(`3822 step failed: ${err.message.split('\n')[0]}`);
}

// ---------------------------------------------------------------------------
// TG Form 22: a member of staff opens a staff activity link.
// ---------------------------------------------------------------------------
try {
  const q = new URLSearchParams({ form: 'tg22', activity: 'Annual Camp 2027', location: 'RAF Valley', from: '2027-07-10', to: '2027-07-17' });
  await page.goto(`${BASE}?${q}`);
  if ((await heading()) !== 'Staff activity form') problems.push(`tg22: unexpected start ${await heading()}`);
  await next();
  await fill('staff.rank', 'Fg Off');
  await fill('staff.surname', 'Example');
  await fill('staff.forenames', 'Morgan');
  await fillDate('staff.dob', '1985-03-14');
  await fill('staff.gender', 'Female');
  await fill('staff.religiousNeeds', 'None');
  await fill('staff.dietary', 'None');
  if ((await page.inputValue('[data-path="staff.unit"]')) !== '440 (1st Manx) Sqn') problems.push('tg22: unit not pre-filled');
  await next();
  await fill('contacts.nokName', 'Sam Example');
  await fill('contacts.nokRelationship', 'Spouse');
  await fill('contacts.homeAddress', '1 Example Street\nDouglas\nIM1 1AA');
  await fill('contacts.mobilePhone', '07624 000000');
  await next();
  if ((await heading()) !== 'Your doctor') problems.push(`tg22: expected doctor step, got ${await heading()}`);
  await page.selectOption('[data-path="medical.practice"]', 'kensington');
  await page.waitForFunction(() => document.querySelector('[data-path="medical.surgery"]')?.value === 'Kensington Health Centre');
  await next();
  await check('hasConditions', 'no');
  await next();
  await sign('staff', 'Morgan', 'Example');
  await next();
  await page.waitForSelector('h1:text-is("Check your answers")', { timeout: 10000 });
  await shot('tg22-review');
  await next();
  await page.waitForSelector('text=Your PDF is ready', { timeout: 15000 });
  const [d22] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=download]')]);
  pdfTg22 = `${OUT}/${d22.suggestedFilename()}`;
  await d22.saveAs(pdfTg22);
} catch (err) {
  await shot('failure-tg22').catch(() => {});
  problems.push(`tg22 step failed: ${err.message.split('\n')[0]}`);
}

console.log(JSON.stringify({ pdf: pdfPath, pdf3822, pdfTg22, mailto, problems, external }, null, 2));
await browser.close();
if (problems.length || external.length) process.exit(1);
