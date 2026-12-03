import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { tg22Pack } from '../src/packs/tg22';
import { buildStaffSubmission } from '../src/pdf/tg22';
import { sampleStaff } from './sampleStaff';

const assets = {
  fontRegular: readFileSync('public/fonts/LiberationSans-Regular.ttf'),
  fontBold: readFileSync('public/fonts/LiberationSans-Bold.ttf'),
};
const png = readFileSync('tests/fixtures/signature.png');

async function build(opts: Parameters<typeof sampleStaff>[0]) {
  const d = sampleStaff(opts);
  d.signature!.png = png;
  return PDFDocument.load(await buildStaffSubmission(d, assets));
}

describe('TG Form 22', () => {
  it('is one page, plus one TG Form 23 per condition', async () => {
    expect((await build({ conditions: 0 })).getPageCount()).toBe(1);
    expect((await build({ conditions: 3 })).getPageCount()).toBe(4);
  });

  it('fits long answers on the page', async () => {
    // Throws if the drawn layout runs off the page.
    await expect(build({ conditions: 1, long: true })).resolves.toBeTruthy();
  });

  it('keeps personal data out of the PDF metadata', async () => {
    const doc = await build({ conditions: 1 });
    const meta = [doc.getTitle(), doc.getSubject(), doc.getAuthor(), doc.getKeywords()].join(' ');
    expect(meta).not.toMatch(/Example|Morgan/);
  });

  it('is always signed by the staff member', () => {
    const p = tg22Pack();
    expect(p.signers(p.empty(), '2026-12-03').map((s) => s.id)).toEqual(['staff']);
  });
});
