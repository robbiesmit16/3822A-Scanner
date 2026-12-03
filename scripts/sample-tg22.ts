/** Write a sample TG Form 22 (+ TG 23s) PDF from fictitious data: npm run sample:tg22 -- [out.pdf] [--conditions=N] [--long] */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildStaffSubmission } from '../src/pdf/tg22';
import { sampleStaff } from '../tests/sampleStaff';

const args = process.argv.slice(2);
const out = args.find((a) => a.endsWith('.pdf')) ?? 'sample-tg22.pdf';
const conditions = Number(args.find((a) => a.startsWith('--conditions='))?.split('=')[1] ?? 1);
const d = sampleStaff({ conditions, long: args.includes('--long') });
d.signature!.png = readFileSync('tests/fixtures/signature.png');
const bytes = await buildStaffSubmission(d, {
  fontRegular: readFileSync('public/fonts/LiberationSans-Regular.ttf'),
  fontBold: readFileSync('public/fonts/LiberationSans-Bold.ttf'),
});
writeFileSync(out, bytes);
console.log(`Wrote ${out} (${bytes.length} bytes)`);
