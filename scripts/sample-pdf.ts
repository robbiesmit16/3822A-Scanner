/**
 * Generate a sample submission with dummy data, for checking field placement.
 * Usage: npm run sample -- [output.pdf] [--adult] [--long]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSubmission } from '../src/pdf/build';
import { sampleData } from '../tests/sample';

const args = process.argv.slice(2);
const out = args.find((a) => a.endsWith('.pdf')) ?? 'sample.pdf';
const data = sampleData({ adult: args.includes('--adult'), long: args.includes('--long') });
data.signature!.png = readFileSync('tests/fixtures/signature.png');

const bytes = await buildSubmission(data, {
  tg21Template: readFileSync('public/forms/TG_Form_021.pdf'),
  fontRegular: readFileSync('public/fonts/LiberationSans-Regular.ttf'),
  fontBold: readFileSync('public/fonts/LiberationSans-Bold.ttf'),
});
writeFileSync(out, bytes);
console.log(`Wrote ${out} (${bytes.length} bytes)`);
