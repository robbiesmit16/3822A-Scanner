/**
 * Prepare the official 3822A/3822H PDFs for the browser: record every field's position,
 * strip the form (and the large font resources it embeds) and write a small flat copy.
 * Runs automatically before `npm run dev` and `npm run build`. Output is not committed.
 *
 *   forms/source/RAFAC_Form_3822A.pdf  ->  public/forms/RAFAC_Form_3822A.prepared.pdf + .fields.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Template } from '../src/pdf/template';

const FORMS = ['RAFAC_Form_3822A', 'RAFAC_Form_3822H'];
mkdirSync('public/forms', { recursive: true });
for (const name of FORMS) {
  const template = await Template.load(readFileSync(`forms/source/${name}.pdf`));
  const pdf = await template.preparedPdf();
  writeFileSync(`public/forms/${name}.prepared.pdf`, pdf);
  writeFileSync(`public/forms/${name}.fields.json`, JSON.stringify(template.fieldsJson()));
  console.log(`${name}: ${template.names().length} fields, ${(pdf.length / 1024).toFixed(0)} KB`);
}
