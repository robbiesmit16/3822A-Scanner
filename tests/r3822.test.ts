import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import { R3822Assets, Template, build3822 } from '../src/pdf/r3822';
import { ALLERGIES, CONSENTS, DIETS, ETHNICITIES, H_CONDITIONS, YOUTH_ORGS, cadetSigns3822H, healthFormCount } from '../src/r3822/model';
import { r3822Pack } from '../src/packs/r3822';
import { sample3822 } from './sample3822';

const png = readFileSync('tests/fixtures/signature.png');
const sig = (forename: string, surname: string, date = '2026-12-02') => ({ png, name: `${forename} ${surname}`, forename, surname, date });
let assets: R3822Assets;

beforeAll(async () => {
  assets = {
    form3822A: await Template.load(readFileSync('forms/source/RAFAC_Form_3822A.pdf')),
    form3822H: await Template.load(readFileSync('forms/source/RAFAC_Form_3822H.pdf')),
    fontRegular: readFileSync('public/fonts/LiberationSans-Regular.ttf'),
  };
});

const pages = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPageCount();

describe('3822 templates', () => {
  it('still have every field the mapping relies on', () => {
    const a = new Set(assets.form3822A.names());
    const h = new Set(assets.form3822H.names());
    const needA = [
      ...ETHNICITIES.map((e) => e.field),
      ...YOUTH_ORGS.flatMap((o) => [`${o.field}_Yes`, `${o.field}_No`]),
      ...Object.values(CONSENTS).flatMap((c) => [`${c.field}_Yes`, `${c.field}_No`]),
      'Forename',
      'Surname',
      'Signature',
      'Date4_af_date',
    ];
    const needH = [
      ...H_CONDITIONS.map((c) => c.field),
      ...ALLERGIES.flatMap((x) => [x.tick, x.auto, `${x.sev} - Mild`, `${x.sev} - Moderate`, `${x.sev} - Severe`]),
      ...DIETS.map((x) => x.field),
      'Parent Signature',
      'Cadet Signature',
    ];
    for (const n of needA) expect(a, `3822A missing ${n}`).toContain(n);
    for (const n of needH) expect(h, `3822H missing ${n}`).toContain(n);
  });

  it('leaves no fillable fields in the output', async () => {
    const out = await build3822(sample3822(), { parent: sig('Pat', 'Testington-Smythe') }, assets);
    const doc = await PDFDocument.load(out);
    expect(doc.getForm().getFields()).toHaveLength(0);
  });
});

describe('build3822', () => {
  it('joining with three conditions: 3822A (5 pages) + two 3822Hs (2 pages each)', async () => {
    const d = sample3822({ conditions: 3 });
    expect(healthFormCount(d)).toBe(2);
    expect(await pages(await build3822(d, { parent: sig('Pat', 'Testington-Smythe') }, assets))).toBe(9);
  });

  it('joining without medical matters: 3822A only', async () => {
    const d = sample3822();
    d.hasMedical = 'no';
    expect(await pages(await build3822(d, { parent: sig('Pat', 'Testington-Smythe') }, assets))).toBe(5);
  });

  it('health only: a single 3822H', async () => {
    const d = sample3822({ mode: 'health', conditions: 1, age16: true });
    expect(await pages(await build3822(d, { cadet: sig('Alexandra', 'Testington-Smythe') }, assets))).toBe(2);
  });
});

describe('who signs', () => {
  it('3822H: cadet from their 16th birthday', () => {
    expect(cadetSigns3822H('2010-12-02', '2026-12-01')).toBe(false);
    expect(cadetSigns3822H('2010-12-02', '2026-12-02')).toBe(true);
  });

  const ids = (mode: 'joining' | 'health', dob: string, medical: 'yes' | 'no' = 'yes') => {
    const p = r3822Pack(mode);
    const d = p.empty();
    d.cadet.dob = dob;
    if (mode === 'joining') d.hasMedical = medical;
    return p.signers(d, '2026-12-02').map((s) => s.id);
  };

  it('joining, under 16: parent signs both forms', () => expect(ids('joining', '2013-01-01')).toEqual(['parent']));
  it('joining, 16+, with 3822H: parent and cadet', () => expect(ids('joining', '2010-01-01')).toEqual(['parent', 'cadet']));
  it('joining, 16+, no 3822H: parent only', () => expect(ids('joining', '2010-01-01', 'no')).toEqual(['parent']));
  it('health only, under 16: parent', () => expect(ids('health', '2013-01-01')).toEqual(['parent']));
  it('health only, 16+: cadet', () => expect(ids('health', '2010-01-01')).toEqual(['cadet']));
});

describe('schoolName', () => {
  it('uses the full name of a listed school, or the typed name for "other"', async () => {
    const { schoolName } = await import('../src/r3822/model');
    const d = sample3822();
    expect(schoolName(d)).toBe('Example High School');
    d.additional.schoolChoice = 'qe2';
    expect(schoolName(d)).toBe('Queen Elizabeth II High School');
    d.additional.schoolChoice = 'home';
    expect(schoolName(d)).toBe('Home schooled');
  });
});
