/**
 * Generate a sample 3822A/H submission with dummy data.
 * Usage: npm run sample:3822 -- [out.pdf] [--health] [--age16] [--conditions=N]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Template, build3822 } from '../src/pdf/r3822';
import { sample3822 } from '../tests/sample3822';

const args = process.argv.slice(2);
const out = args.find((a) => a.endsWith('.pdf')) ?? 'sample-3822.pdf';
const n = Number(args.find((a) => a.startsWith('--conditions='))?.split('=')[1] ?? 2);
const age16 = args.includes('--age16');
const data = sample3822({ mode: args.includes('--health') ? 'health' : 'joining', conditions: n, age16 });
const png = readFileSync('tests/fixtures/signature.png');
const parent = { png, name: 'Pat Testington-Smythe', forename: 'Pat', surname: 'Testington-Smythe', date: '2026-12-02' };
const cadet = { png, name: 'Alexandra Testington-Smythe', forename: 'Alexandra', surname: 'Testington-Smythe', date: '2026-12-02' };
const bytes = await build3822(data, { parent: data.mode === 'joining' || !age16 ? parent : undefined, cadet: age16 ? cadet : undefined }, {
  form3822A: await Template.load(readFileSync('forms/source/RAFAC_Form_3822A.pdf')),
  form3822H: await Template.load(readFileSync('forms/source/RAFAC_Form_3822H.pdf')),
  fontRegular: readFileSync('public/fonts/LiberationSans-Regular.ttf'),
});
writeFileSync(out, bytes);
console.log(`Wrote ${out} (${bytes.length} bytes)`);
