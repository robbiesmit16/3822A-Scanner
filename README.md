# 440 (1st Manx) Sqn – digital cadet forms

A website where parents (and cadets, where the form says they sign) and staff fill in and sign RAFAC forms on their phone. The result is a single PDF, which they email to **440@rafac.mod.gov.uk**.

| Link | Forms | Used for |
|---|---|---|
| `?form=3822a` | **RAFAC Form 3822A** Consent Certificate, plus **RAFAC Form 3822H** Health Declaration if the parent answers yes to Section 4 | Joining the squadron |
| `?form=3822h` | **RAFAC Form 3822H** only | New or changed medical condition, allergy or diet |
| `?form=tg21` (or a staff activity link) | **TG Form 21** Activity Consent, plus a **TG Form 23** Health Declaration for each condition | A specific activity |
| `?form=tg22` (or a staff activity link) | **TG Form 22** Activity Form – Staff, plus a **TG Form 23** for each condition | Adult staff (CFAVs, CIs, staff cadets 18+) for a specific activity |

With nothing in the link, the site asks which form is needed.

## How personal data is handled

The core rule: **no personal information is stored or processed anywhere except the parent's own device and RAFAC's own systems.**

- **No server.** It's a static website (HTML, JS, the blank form and two fonts). There is no backend, database, cookies, analytics or third-party scripts.
- **Nothing can leave the browser.** A strict Content-Security-Policy (`default-src 'none'; connect-src 'self'; form-action 'none'`) blocks the page from sending data anywhere, even if a dependency misbehaved. The automated browser test checks that no request leaves the site.
- **Nothing is stored.** Answers live in memory only: no `localStorage`, `sessionStorage` or IndexedDB. Closing or refreshing the tab erases them, and "Clear everything and finish" wipes them deliberately.
- **The PDF is made on the device** with [pdf-lib](https://pdf-lib.js.org/). It's flattened (no editable fields), and the PDF metadata contains no personal data.
- **The parent sends it themselves**: through the phone's share sheet (mail app, PDF already attached), or by downloading it and attaching it to a pre-addressed email. This is the same route as emailing a scanned paper form today.
- **The destination address is fixed** in `src/config.ts`. It is never read from the URL, so a tampered link can't redirect completed forms.

## Using it

**Staff** open `link.html` (for example `https://<your-site>/link.html`), choose the form and, for the cadet or staff activity forms, enter the activity, location and dates. Send the generated link to parents. The link contains only the form type and activity details (no personal data); activity details are pre-filled and locked.

**TG 21/23 steps:** activity, cadet details, next of kin, doctor, free school meals, health (one TG Form 23 per condition), declaration and signature, check answers, send.

**TG 22 steps (staff):** activity, your details (rank, unit and wing pre-filled for 440, service number), next of kin, doctor, health (one TG Form 23 per condition), declaration and signature, check answers, send. Staff always sign their own form, and the date of birth must show they're 18 or over.

**3822A/H steps:** cadet details (1a), external agency and youth organisations (1b, 1d), cadet contact details (1c), next of kin (2a), optional additional contact (2b), consents (Section 3, with the form's full wording available under each heading), medical and consent to treatment (Sections 4–5), then if there are medical matters the 3822H (conditions, EHC plan, details of each condition, allergies, diet), additional information and communication preferences (Sections 6, 8), declaration and signature, check answers, send. The health-only link asks just the cadet's name and date of birth, then the 3822H questions. The 3822H has room for two conditions, so a third or later condition goes on an extra copy automatically.

**Who signs** is worked out from the date of birth and today's date:

| Form | Signed by |
|---|---|
| TG Form 21 / 23 | Parent or guardian if the cadet is under 18; the cadet if 18 or over |
| TG Form 22 / 23 (staff) | The member of staff |
| RAFAC Form 3822A | Always the parent or guardian with parental responsibility |
| RAFAC Form 3822H | Parent or guardian if the cadet is under 16; the cadet if 16 or over |

So a 16 or 17-year-old joining with a health declaration needs two signatures: the parent signs the 3822A, the cadet signs the 3822H. The signature page asks for both, one after the other on the same device.

TG Form 21 only asks for a DBS / Disclosure Scotland / AccessNI number if the cadet will be 18 by the last day of the activity. If anyone changes an answer after signing, all signatures are cleared and must be done again.

## The official forms

| Form | Source in repo | How it's produced |
|---|---|---|
| TG Form 21 v6.0 | `public/forms/TG_Form_021.pdf` | The official PDF is filled in. Its fields are only named `Text1`–`Text48`, so their meaning was worked out from their position: see `TG21_FIELDS` in `src/pdf/tg21.ts`. Signatures and the DBS number have no field, so they are placed at fixed positions (`TG21_AREAS`). |
| TG Form 22 v3.0 | `forms/source/TG_Form_022.docx` | Also only published as a Word document, so `src/pdf/tg22.ts` redraws it, using the column widths from the Word file's tables. |
| TG Form 23 v7.0 | `forms/source/TG_Form_023.docx` | HQ only publishes this as a Word document, so `src/pdf/tg23.ts` redraws it, reproducing the official wording and layout. |
| RAFAC Form 3822A v13.0 | `forms/source/RAFAC_Form_3822A.pdf` | The official fillable PDF. Its fields have meaningful names (mapped in `src/r3822/model.ts` and `src/pdf/r3822.ts`). |
| RAFAC Form 3822H v6.0 | `forms/source/RAFAC_Form_3822H.pdf` | As above. |

All are the exact versions published on Bader (hashes in `forms/manifest.json`).

The official 3822 PDFs are 4.3 MB and 1.1 MB, mostly embedded fonts used only by their form fields. At build time `scripts/prepare-forms.ts` reads every field's position, removes the fields, and writes a small flat copy (`public/forms/*.prepared.pdf`, about 400 KB and 300 KB) plus the positions (`*.fields.json`). In every case the output PDF is flat: values are drawn onto the page, so nothing can be edited afterwards.

Some quirks of the official 3822 forms that the mapping handles: the cadet's postcode box is named `Country_2`; the 3822H "sought advice" boxes for condition 1 and 2 share the same names; some names contain double spaces or misspellings (`Diabeties`, `Gluton Free`); and "Other (please specify)" for gender has no box, so the text is placed beside it.

### Isle of Man GP practices

On the TG Form 21 doctor step, parents can pick their practice from a list, which fills in the practice name, address and phone number, and suggests that practice's doctors. Parents can still edit everything, or choose "Other". The list is in `src/gp-practices.ts`, copied from the DHSC "GP Practice List" PDF dated 28.10.26 (linked from [gov.im › Doctors](https://www.gov.im/categories/health-and-wellbeing/doctors)). When a new list is published, update that file and `GP_LIST_DATE`. It isn't checked automatically.

### Weekly change check

`.github/workflows/check-forms.yml` runs every Monday. It downloads each form that has a link in `forms/manifest.json` from Bader and compares them with the copies here. If a form has changed, or a link no longer returns the file, it opens a GitHub issue explaining what to do, with the new file attached to the workflow run. Run it on demand from the **Actions** tab.

When a form changes:

1. Replace the file and update its `sha256` and `version` in `forms/manifest.json`.
2. **Form 21:** check `TG21_FIELDS` / `TG21_AREAS` still match. **Form 23:** update `TEXT` / `TG23_VERSION` in `tg23.ts`. **3822A/H:** `npm test` fails if any field name the mapping uses has gone; fix the names in `src/r3822/model.ts` / `src/pdf/r3822.ts`, and update the declaration wording in `src/packs/r3822.ts` if it changed.
3. Run `npm run sample` and `npm run sample -- sample-adult.pdf --adult --long` (TG forms), `npm run sample:tg22` (TG 22), or `npm run sample:3822`, `npm run sample:3822 -- --conditions=3` and `npm run sample:3822 -- --health --age16` (3822s). Open the PDFs and check every value sits in the right box.
4. Run `npm test`.

The 3822A/H have no Bader link in the manifest yet (Bader's download links sit behind a sign-in), so they aren't checked automatically. Add the `url` when known.

## Development

```sh
npm install
npm run dev        # local dev server
npm test           # unit + PDF tests
npm run build      # production build into dist/
npm run sample     # write sample.pdf (TG 21/23) from dummy data
npm run sample:3822  # write a sample 3822A/H PDF
npm run sample:tg22  # write a sample TG 22 (staff) PDF
```

End-to-end test (needs Playwright with Chromium):

```sh
npm run build && npx vite preview --port 4173 &
BASE_URL=http://localhost:4173/ node tests/e2e/flow.mjs
```

### Layout

```
index.html, link.html     parent form and staff link builder
src/config.ts             squadron name, unit, wing, inbox
src/main.ts               picks the form set from the link, or shows the chooser
src/app/engine.ts         step flow, validation, signatures, review, PDF creation, sending
src/packs/                the questions and wording for each form set (tg21.ts, tg22.ts, r3822.ts; activity.ts is shared by TG 21 and 22)
src/model.ts, src/steps.ts       TG 21/23 data, age rules and questions
src/r3822/model.ts        3822A/H data, option lists and field names
src/ui/                   field rendering, signature pad
src/pdf/                  TG 21 filling, TG 23 drawing, 3822A/H filling (template.ts is the generic filler)
forms/                    manifest of official forms + source files
scripts/check-forms.mjs   Bader change check
scripts/prepare-forms.ts  build-time preparation of the 3822 templates
```

## Deployment

`.github/workflows/deploy.yml` builds and publishes `dist/` to **GitHub Pages** on every push to `main`. To turn it on: **Settings → Pages → Source: GitHub Actions**.

GitHub Pages on a **private** repository needs a paid GitHub plan. Nothing in this repo is sensitive (the forms are publicly published, and there are no secrets or personal data), so making the repository public is the simplest option. Any static host (Cloudflare Pages, Netlify) also works: serve the `dist/` folder.

## Licences

Liberation Sans fonts: SIL Open Font License 1.1 (`public/fonts/LICENSE.txt`). TG Forms 21, 22 and 23 and RAFAC Forms 3822A and 3822H are © Crown copyright / RAFAC, reproduced unchanged from Bader.
