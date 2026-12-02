import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { buildSubmission } from '../src/pdf/build';
import { TG21_FIELDS } from '../src/pdf/tg21';
import { sampleData } from './sample';

const assets = {
  tg21Template: readFileSync('public/forms/TG_Form_021.pdf'),
  fontRegular: readFileSync('public/fonts/LiberationSans-Regular.ttf'),
  fontBold: readFileSync('public/fonts/LiberationSans-Bold.ttf'),
};
const signature = readFileSync('tests/fixtures/signature.png');

function withSignature(opts: Parameters<typeof sampleData>[0] = {}) {
  const d = sampleData(opts);
  d.signature!.png = signature;
  return d;
}

describe('TG Form 21 template', () => {
  it('still has every field the mapping relies on', async () => {
    const doc = await PDFDocument.load(assets.tg21Template);
    const names = new Set(doc.getForm().getFields().map((f) => f.getName()));
    const expected = Object.values(TG21_FIELDS).flat();
    for (const name of expected) expect(names, `missing ${name}`).toContain(name);
  });
});

describe('buildSubmission', () => {
  it('produces Form 21 plus one Form 23 per condition, flattened', async () => {
    const bytes = await buildSubmission(withSignature(), assets);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getForm().getFields()).toHaveLength(0);
  });

  it('produces only Form 21 when there are no conditions', async () => {
    const d = withSignature();
    d.conditions = [];
    const doc = await PDFDocument.load(await buildSubmission(d, assets));
    expect(doc.getPageCount()).toBe(1);
  });

  it('copes with long text, an adult signer and characters outside the font', async () => {
    const d = withSignature({ adult: true, long: true });
    d.cadet.forenames = 'Zoë Łucja 李';
    const doc = await PDFDocument.load(await buildSubmission(d, assets));
    expect(doc.getPageCount()).toBe(3);
  });

  it('keeps personal data out of the PDF metadata', async () => {
    const doc = await PDFDocument.load(await buildSubmission(withSignature(), assets));
    const meta = [doc.getTitle(), doc.getAuthor(), doc.getSubject(), doc.getKeywords()].join(' ');
    expect(meta).not.toMatch(/Testington/i);
  });
});
