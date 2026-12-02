# 440 (1st Manx) Sqn – digital TG Form 21 / TG Form 23

A website where parents (or cadets aged 18+) fill in and sign **TG Form 21** (Activity Consent – Cadet) and, if the cadet has any medical conditions, a **TG Form 23** (Health Declaration) for each one. The result is a single PDF, which they email to **440@rafac.mod.gov.uk**.

TG Forms 21 and 23 replaced the old RAF Forms 3822A and 3822H.

## How personal data is handled

The core rule: **no personal information is stored or processed anywhere except the parent's own device and RAFAC's own systems.**

- **No server.** It's a static website (HTML, JS, the blank form and two fonts). There is no backend, database, cookies, analytics or third-party scripts.
- **Nothing can leave the browser.** A strict Content-Security-Policy (`default-src 'none'; connect-src 'self'; form-action 'none'`) blocks the page from sending data anywhere, even if a dependency misbehaved. The automated browser test checks that no request leaves the site.
- **Nothing is stored.** Answers live in memory only: no `localStorage`, `sessionStorage` or IndexedDB. Closing or refreshing the tab erases them, and "Clear everything and finish" wipes them deliberately.
- **The PDF is made on the device** with [pdf-lib](https://pdf-lib.js.org/). It's flattened (no editable fields), and the PDF metadata contains no personal data.
- **The parent sends it themselves**: through the phone's share sheet (mail app, PDF already attached), or by downloading it and attaching it to a pre-addressed email. This is the same route as emailing a scanned paper form today.
- **The destination address is fixed** in `src/config.ts`. It is never read from the URL, so a tampered link can't redirect completed forms.

## Using it

**Staff** open `link.html` (for example `https://<your-site>/link.html`), enter the activity, location and dates, and send the generated link to parents. The link contains only those activity details, which are then pre-filled and locked.

**Parents** open the link and work through these steps: activity, cadet details, next of kin, doctor, free school meals, health (one TG Form 23 per condition), declaration and signature, check answers, and send. Without a staff link, parents type the activity details in themselves.

The app works out who signs from the date of birth and today's date: a parent or guardian if the cadet is under 18, the cadet if 18 or over. It only asks for a DBS / Disclosure Scotland / AccessNI number if the cadet will be 18 by the last day of the activity. If the parent changes any answer after signing, the signature is cleared and they must sign again.

## The official forms

| Form | Source in repo | How it's produced |
|---|---|---|
| TG Form 21 v6.0 | `public/forms/TG_Form_021.pdf` | The official PDF is filled in. Its fields are only named `Text1`–`Text48`, so their meaning was worked out from their position: see `TG21_FIELDS` in `src/pdf/tg21.ts`. Signatures and the DBS number have no field, so they are placed at fixed positions (`TG21_AREAS`). |
| TG Form 23 v7.0 | `forms/source/TG_Form_023.docx` | HQ only publishes this as a Word document, so `src/pdf/tg23.ts` redraws it, reproducing the official wording and layout. |

Both files are the exact versions published on Bader (links in `forms/manifest.json`).

### Weekly change check

`.github/workflows/check-forms.yml` runs every Monday. It downloads both forms from Bader and compares them with the copies here. If a form has changed, or a link no longer returns the file, it opens a GitHub issue explaining what to do, with the new file attached to the workflow run. Run it on demand from the **Actions** tab.

When a form changes:

1. Replace the file and update its `sha256` and `version` in `forms/manifest.json`.
2. **Form 21:** check `TG21_FIELDS` / `TG21_AREAS` still match. **Form 23:** update `TEXT` / `TG23_VERSION` in `tg23.ts`.
3. Run `npm run sample` and `npm run sample -- sample-adult.pdf --adult --long`, then open the PDFs and check every value sits in the right box.
4. Run `npm test`.

## Development

```sh
npm install
npm run dev        # local dev server
npm test           # unit + PDF tests
npm run build      # production build into dist/
npm run sample     # write sample.pdf from dummy data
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
src/model.ts              data types, age/date rules, validation helpers
src/steps.ts              the questions on each step
src/main.ts               step flow, review, PDF generation, sending
src/ui/                   field rendering, signature pad
src/pdf/                  TG Form 21 filling, TG Form 23 drawing, combining
forms/                    manifest of official forms + TG Form 23 source
scripts/check-forms.mjs   Bader change check
```

## Deployment

`.github/workflows/deploy.yml` builds and publishes `dist/` to **GitHub Pages** on every push to `main`. To turn it on: **Settings → Pages → Source: GitHub Actions**.

GitHub Pages on a **private** repository needs a paid GitHub plan. Nothing in this repo is sensitive (the forms are publicly published, and there are no secrets or personal data), so making the repository public is the simplest option. Any static host (Cloudflare Pages, Netlify) also works: serve the `dist/` folder.

## Licences

Liberation Sans fonts: SIL Open Font License 1.1 (`public/fonts/LICENSE.txt`). TG Forms 21 and 23 are © Crown copyright / RAFAC, reproduced unchanged from Bader.
