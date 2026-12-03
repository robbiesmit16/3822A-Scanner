import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFImage, PDFPage, rgb } from 'pdf-lib';
import { CONFIG } from '../config';
import { ukDate } from '../model';
import { StaffForm, TG22_VERSION } from '../tg22/model';
import { hhmm, isoLocal } from './build';
import { wrap } from './text';
import { Fonts, drawSignature } from './tg21';
import { LABEL, PAD, PAGE_H, PAGE_W, Pen, W, X0, X1, drawTg23Page } from './tg23';

/**
 * TG Form 22 "Activity Form – Staff" (v3.0, as published on Bader). HQ only publishes this as a
 * Word document, so it is drawn here, reproducing the official wording and layout. Column widths
 * are taken from the Word document's table grids.
 */

const TEXT = {
  header: 'OFFICIAL (SENSITIVE) – PERSONAL DATA',
  formNo: 'TG Form 22',
  title: 'Activity Form – Staff',
  healthTitle: 'Health Questionnaires',
  health1: 'If you currently, or have ever, suffered from any of the conditions listed below you are to complete a TG Form 23 ',
  health1Bold: 'for EACH condition',
  conditionList:
    'Allergies, asthma, behavioural problems, blackouts, chest conditions, diabetes, ear or sinus problems, epilepsy, fainting, headaches, heart conditions, muscular/skeletal problems, vision problems, any previous major illness, any previous major injury, any condition not listed above.',
  overseas: 'If travelling overseas a TG Form 23 is to be completed in respect of any ongoing conditions experienced in the preceding 12 months.',
  count: ['Number of', 'TG Form 23s', 'completed:'],
  countNote: ['(one form for', 'each condition)'],
  dpaTitle: 'Data Protection Act',
  dpa: 'DPA 2018. This form contains personal data as defined by the DPA 2018.  The RAFAC will protect the personal data provided and ensure that it is not passed to anyone who is not authorised to see it.  The information provided will be processed in accordance with the regulations contained in the Act and the RAFAC privacy notice which is available at the links below:',
  dpaLinks: ['https://www.raf.mod.uk/aircadets/the-hangar/staff-resources/', 'RAFAC Privacy Notice Cadet', 'RAFAC Privacy Notice CFAV'],
  declaration: 'Declaration',
  decl1: 'I wish to take part in the activity detailed above.',
  decl2:
    'I certify that I am fit to participate in supervisory duties and to take part in what may be strenuous pursuits.  I have declared all medical matters that may affect my participation. I will inform the officer in charge of any additional medical matter that may occur after signing this form.  The names given above are my legal names.',
  name: 'Name in BLOCK Letters:',
  footer: 'OFFICIAL (SENSITIVE) – PERSONAL DATA',
} as const;

/** Word table width in twips; columns below are in twips and scaled to the page. */
const GRID = 10682;
const tw = (twips: number) => (twips / GRID) * W;

type Cell = { label: string; labelRest?: string; w: number; value?: string; multiline?: boolean };

/** Draw one table row of labelled cells. Returns the x of each cell's left edge. */
function row(p: Pen, top: number, h: number, cells: Cell[], x = X0): number[] {
  const edges: number[] = [];
  for (const c of cells) {
    edges.push(x);
    cell(p, x, top, tw(c.w), h, c);
    x += tw(c.w);
  }
  return edges;
}

function cell(p: Pen, x: number, top: number, w: number, h: number, c: Cell): void {
  p.box(x, top, w, h, 0.5);
  const lw = p.text(c.label, x + PAD, top - LABEL - 2, { bold: true });
  if (c.labelRest) p.text(c.labelRest, x + PAD + lw, top - LABEL - 2);
  if (c.value) p.value(c.value, { x: x + 2, y: top - h + 2, width: w - 4, height: h - LABEL - 6 }, c.multiline ?? false);
}

/** Paragraph made of regular and bold runs, wrapped together. Returns height used. */
function rich(p: Pen, runs: { text: string; bold?: boolean }[], x: number, yTop: number, width: number, size = LABEL): number {
  const leading = size * 1.18;
  const words = runs.flatMap((r) => r.text.split(/(?<=\s)/).filter(Boolean).map((t) => ({ t, bold: r.bold ?? false })));
  const font = (b: boolean) => (b ? p.fonts.bold : p.fonts.regular);
  let line = 0;
  let cx = x;
  for (const { t, bold } of words) {
    const word = t.replace(/\s+$/, '');
    const wWord = font(bold).widthOfTextAtSize(word, size);
    if (cx > x && cx + wWord > x + width) {
      line++;
      cx = x;
    }
    p.text(word, cx, yTop - size - line * leading, { bold, size });
    cx += font(bold).widthOfTextAtSize(t, size);
  }
  return (line + 1) * leading;
}

export function drawTg22Page(doc: PDFDocument, d: StaffForm, fonts: Fonts, signature: PDFImage | null): PDFPage {
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const p = new Pen(page, fonts);
  const { bold, regular } = fonts;
  const s = d.staff;
  const k = d.contacts;
  const m = d.medical;

  // Header
  p.text(TEXT.header, (PAGE_W - regular.widthOfTextAtSize(TEXT.header, 10)) / 2, p.y - 10, { size: 10 });
  p.text(TEXT.formNo, X1 - regular.widthOfTextAtSize(TEXT.formNo, 10), p.y - 10, { size: 10 });
  p.y -= 26;
  p.text(TEXT.title, (PAGE_W - bold.widthOfTextAtSize(TEXT.title, 12)) / 2, p.y - 6, { bold: true, size: 12 });
  p.y -= 12;

  const GAP = 5;
  const H = 26;

  // Activity
  row(p, p.y, H, [
    { label: 'Activity', w: 3652, value: d.activity.name },
    { label: 'Location', w: 3544, value: d.activity.location },
    { label: 'Date From', w: 1701, value: ukDate(d.activity.dateFrom) },
    { label: 'Date To', w: 1785, value: ukDate(d.activity.dateTo) },
  ]);
  p.box(X0, p.y, W, H, 1);
  p.y -= H + GAP;

  // Personal details
  {
    const top = p.y;
    row(p, top, H, [
      { label: 'Rank', w: 959, value: s.rank },
      { label: 'Surname', w: 2693, value: s.surname.toUpperCase() },
      { label: 'Forename(s)', w: 4111, value: s.forenames },
      { label: 'Date of Birth', w: 1984, value: ukDate(s.dob) },
      { label: 'Gender', w: 935, value: s.gender },
    ]);
    row(p, top - H, H, [
      { label: 'ATC / CCF Unit', w: 3369, value: s.unit },
      { label: 'ATC Wing / CCF Area', w: 3685, value: s.wing },
      { label: 'Nationality', w: 3628, value: s.nationality },
    ]);
    row(p, top - H * 2, H, [
      { label: 'Religion', w: 2093, value: s.religion },
      { label: 'Special Religious Needs', w: 4961, value: s.religiousNeeds },
      { label: 'Service Number', w: 3628, value: s.serviceNumber },
    ]);
    row(p, top - H * 3, H, [{ label: 'Dietary Requirements', w: GRID, value: s.dietary }]);
    p.box(X0, top, W, H * 4, 1);
    p.y -= H * 4 + GAP;
  }

  // Next of kin and contacts. The alternative contact column spans all three rows; the home
  // address spans the lower two.
  {
    const top = p.y;
    const rh = 28;
    row(p, top, rh, [
      { label: 'Next of Kin', w: 3227, value: `${k.nokName}` },
      { label: 'Relationship', w: 4536, value: k.nokRelationship },
    ]);
    const addrW = tw(3227);
    cell(p, X0, top - rh, addrW, rh * 2, { label: 'Home Address', labelRest: ' (incl. Postcode)', w: 0, value: k.homeAddress, multiline: true });
    row(
      p,
      top - rh,
      rh,
      [
        { label: 'Home Telephone', w: 2267, value: k.homePhone },
        { label: 'Mobile Telephone', w: 2269, value: k.mobilePhone },
      ],
      X0 + addrW,
    );
    row(p, top - rh * 2, rh, [{ label: 'Email', w: 4536, value: k.email }], X0 + addrW);
    // Alternative contact (label wraps over two lines in the narrow column).
    const ax = X0 + tw(3227 + 4536);
    const aw = tw(2919);
    p.box(ax, top, aw, rh * 3, 0.5);
    const lines = wrap('Alternative contact details during activity', bold, LABEL, aw - PAD * 2);
    lines.forEach((l, i) => p.text(l, ax + PAD, top - LABEL - 2 - i * LABEL * 1.18, { bold: true }));
    const last = lines[lines.length - 1];
    const lastY = top - LABEL - 2 - (lines.length - 1) * LABEL * 1.18;
    p.text(' (if different)', ax + PAD + bold.widthOfTextAtSize(last, LABEL), lastY);
    const used = lines.length * LABEL * 1.18 + 6;
    p.value(k.altContact, { x: ax + 2, y: top - rh * 3 + 2, width: aw - 4, height: rh * 3 - used - 4 }, true);
    p.box(X0, top, W, rh * 3, 1);
    p.y -= rh * 3 + GAP;
  }

  // Doctor and health questionnaire
  {
    const top = p.y;
    const left = 5637;
    row(p, top, H, [
      { label: 'NHS Number', w: left, value: m.nhsNumber },
      { label: 'Doctor’s Surgery / Practice', w: GRID - left, value: m.surgery },
    ]);
    row(p, top - H, H, [{ label: 'Doctor’s Name', w: left, value: m.doctorName }]);
    row(p, top - H * 2, H, [{ label: 'Doctor’s Telephone Number', w: left, value: m.doctorPhone }]);
    cell(p, X0 + tw(left), top - H, tw(GRID - left), H * 2, {
      label: 'Doctor’s Address',
      labelRest: ' (including Postcode)',
      w: 0,
      value: m.doctorAddress,
      multiline: true,
    });

    // Health questionnaire text (left) and number of TG Form 23s (right)
    const hTop = top - H * 3;
    const lw = tw(5637 + 3260);
    const inner = lw - PAD * 2;
    let h = 2;
    p.text(TEXT.healthTitle, X0 + PAD, hTop - h - LABEL, { bold: true });
    h += LABEL + 2;
    h += rich(p, [{ text: TEXT.health1 }, { text: TEXT.health1Bold, bold: true }, { text: '.' }], X0 + PAD, hTop - h, inner);
    h += p.para(TEXT.conditionList, X0 + PAD, hTop - h, inner);
    h += p.para(TEXT.overseas, X0 + PAD, hTop - h, inner, { bold: true });
    h += 3;
    p.box(X0, hTop, lw, h, 0.5);
    const rx = X0 + lw;
    const rw = W - lw;
    p.box(rx, hTop, rw, h, 0.5);
    TEXT.count.forEach((t, i) => p.text(t, rx + PAD, hTop - LABEL - 2 - i * LABEL * 1.18));
    TEXT.countNote.forEach((t, i) => p.text(t, rx + PAD, hTop - h + 4 + (TEXT.countNote.length - 1 - i) * LABEL * 1.18, { bold: true }));
    const n = String(d.conditions.length);
    const nSize = 16;
    p.page.drawText(n, {
      x: rx + (rw - regular.widthOfTextAtSize(n, nSize)) / 2,
      y: hTop - h / 2 - nSize / 2 + 2,
      size: nSize,
      font: regular,
      color: rgb(0.05, 0.15, 0.55),
    });
    const total = H * 3 + h;
    p.box(X0, top, W, total, 1);
    p.y -= total + GAP;
  }

  // Data Protection Act
  {
    const top = p.y;
    const inner = W - PAD * 2;
    let h = 2;
    p.text(TEXT.dpaTitle, X0 + PAD, top - h - LABEL, { bold: true });
    h += LABEL + 10;
    h += p.para(TEXT.dpa, X0 + PAD, top - h, inner, { bold: true });
    h += 8;
    const size = 7;
    const [l1, l2, l3] = TEXT.dpaLinks;
    p.text(l1, X0 + PAD, top - h - size, { size });
    p.text(l2, X0 + W * 0.55, top - h - size, { size });
    p.text(l3, X0 + W * 0.79, top - h - size, { size });
    h += size + 8;
    p.box(X0, top, W, h, 1);
    p.y -= h + GAP;
  }

  // Declaration
  {
    const top = p.y;
    const inner = W - PAD * 2;
    let h = 2;
    p.text(TEXT.declaration, X0 + PAD, top - h - LABEL, { bold: true });
    h += LABEL + 1;
    h += p.para(TEXT.decl1, X0 + PAD, top - h, inner);
    h += 8;
    h += p.para(TEXT.decl2, X0 + PAD, top - h, inner);
    h += 12;
    p.text(TEXT.name, X0 + PAD, top - h - LABEL, { bold: true });
    h += LABEL + 26;
    const nameLineY = top - h;
    const nameW = 260;
    p.hline(X0 + PAD, nameLineY, nameW, 0.5);
    h += 26;
    const sigLineY = top - h;
    const sw = p.text('Signature:', X0 + PAD, sigLineY + 1, { bold: true });
    const sigX = X0 + PAD + sw + 4;
    const sigW = 130;
    p.hline(sigX, sigLineY, sigW, 0.5);
    const dx = sigX + sigW + 6;
    const dw = p.text('Date:', dx, sigLineY + 1, { bold: true });
    p.hline(dx + dw + 4, sigLineY, 60, 0.5);
    const sig = d.signature;
    if (sig) {
      p.value(sig.name.toUpperCase(), { x: X0 + PAD, y: nameLineY + 1, width: nameW, height: 14 });
      if (signature) drawSignature(page, signature, { x: sigX, y: sigLineY, width: sigW, height: 24 });
      p.value(ukDate(sig.date), { x: dx + dw + 4, y: sigLineY + 1, width: 60, height: 11 }, false, 9);
    }
    h += 10;
    p.box(X0, top, W, h, 1);
    p.y -= h;
  }

  // Footer
  p.text(TEXT.footer, (PAGE_W - regular.widthOfTextAtSize(TEXT.footer, 9)) / 2, 30, { size: 9 });
  const ver = `Version:  ${TG22_VERSION}`;
  p.text(ver, X1 - regular.widthOfTextAtSize(ver, 9), 30, { size: 9 });

  if (p.y < 44) throw new Error(`TG Form 22 layout overflowed the page (y=${p.y.toFixed(1)})`);
  return page;
}

export interface StaffAssets {
  fontRegular: ArrayBuffer | Uint8Array;
  fontBold: ArrayBuffer | Uint8Array;
}

/** TG Form 22 followed by one TG Form 23 per declared condition, all signed by the staff member. */
export async function buildStaffSubmission(data: StaffForm, assets: StaffAssets, now = new Date()): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fonts = {
    regular: await doc.embedFont(assets.fontRegular, { subset: true }),
    bold: await doc.embedFont(assets.fontBold, { subset: true }),
  };
  const signature = data.signature ? await doc.embedPng(data.signature.png) : null;
  drawTg22Page(doc, data, fonts, signature);
  for (const condition of data.conditions) {
    drawTg23Page(doc, data.staff, condition, fonts, signature, { sig: data.signature, adult: true });
  }

  const stamp = `Completed and signed electronically on ${ukDate(isoLocal(now))} at ${hhmm(now)} for ${CONFIG.squadronName}.`;
  const pages = doc.getPages();
  pages.forEach((page, i) =>
    page.drawText(`${stamp}  Page ${i + 1} of ${pages.length}.`, { x: 36, y: 12, size: 6.5, font: fonts.regular, color: rgb(0.35, 0.35, 0.35) }),
  );

  // Keep metadata free of personal data.
  doc.setTitle(`TG Form 22${data.conditions.length ? ' & 23' : ''} – ${data.activity.name}`);
  doc.setSubject('RAFAC staff activity form and health declaration');
  doc.setAuthor(CONFIG.squadronName);
  doc.setCreator('440 Sqn forms (client-side)');
  doc.setProducer('pdf-lib');
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  return doc.save();
}
