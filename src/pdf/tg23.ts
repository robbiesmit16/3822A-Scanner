import { PDFDocument, PDFImage, PDFPage } from 'pdf-lib';
import { Condition, MAX_MEDICATIONS, Signature, ukDate } from '../model';
import { BLACK, Rect, drawFitted, wrap } from './text';
import { Fonts, drawSignature } from './tg21';

/**
 * TG Form 23 "Health Declaration Form" (v7.0, as published on Bader).
 * HQ only publishes this form as a Word document, so it is drawn here,
 * reproducing the official layout and wording. One page per condition.
 */
export const TG23_VERSION = '7.0';

const TEXT = {
  header: 'OFFICIAL (SENSITIVE) – PERSONAL DATA',
  formNo: 'TG Form 23',
  title: 'Health Declaration Form',
  requiredIntro: 'This form is required if you currently, or have ever, suffered from any of the conditions listed below:',
  conditionList:
    'Allergies, asthma, behavioural problems, blackouts, chest conditions, diabetes, ear or sinus problems, epilepsy, fainting, headaches, heart conditions, muscular/skeletal problems, vision problems, any previous major illness, any previous major injury, any condition not listed above.',
  separateForm: 'A separate TG Form 23 is to be completed for each medical condition to be declared.',
  conditionDeclared: 'Condition Declared:',
  medications: 'Medication(s)',
  medCols: ['Name', 'Dosage & Frequency', 'Storage Requirements'],
  routine: 'How are you affected by the condition during normal routine activities:',
  strenuous: 'How are you affected by the condition during strenuous activities:',
  advice: 'Have you sought advice from a healthcare professional about your condition in relation to this activity?',
  adviceDetails: 'If Yes, give details of advice given:',
  additional: 'Additional information / comments regarding the management of your condition:',
  declaration: 'Declaration',
  decl1:
    'I fully understand that the activities may be strenuous and conducted in environmental conditions such as dust, fumes, extremes of temperature and altitudes that may aggravate my condition.  I confirm that I have consulted a healthcare professional if there is any doubt regarding my suitability of the activity or my fitness / ability to take part in the activity.',
  decl2:
    'Should there be any change in my condition after signing this declaration, I will inform the office in charge of the activity prior to travelling to the activity.',
  decl3Bold: 'If travelling overseas:',
  decl3:
    '  I understand that I must give full details of any conditions for which I have been treated in the preceding twelve months of any overseas activities.',
  under18: 'CFAV/Cadet below age 18 (at date of Signature):',
  over18: 'CFAV/Cadet aged 18 or above (at date of Signature):',
  parentName: ['Name in BLOCK Letters', ' (parent / guardian):'],
  cadetName: ['Name in BLOCK Letters', ' (cadet if aged 18 when signing):'],
  dpaTitle: 'Data Protection Act',
  dpa: 'DPA 2018. This form contains personal data as defined by the DPA 2018.  The RAFAC will protect the personal data provided and ensure that it is not passed to anyone who is not authorised to see it.  The information provided will be processed in accordance with the regulations contained in the Act and the RAFAC privacy notice which is available at the links below:',
  dpaLinks: 'https://www.raf.mod.uk/aircadets/the-hangar/staff-resources/      RAFAC Privacy Notice Cadet      RAFAC Privacy Notice CFAV',
  footer: 'OFFICIAL-SENSITIVE– PERSONAL DATA (When Completed)',
} as const;

export const PAGE_W = 595.28;
export const PAGE_H = 841.89;
export const X0 = 36;
export const X1 = PAGE_W - 36;
export const W = X1 - X0;
export const PAD = 3;
export const LABEL = 9;

/** Drawing helpers shared by the forms that are redrawn from Word documents (TG 22, TG 23). */
export class Pen {
  y: number;
  constructor(
    readonly page: PDFPage,
    readonly fonts: Fonts,
  ) {
    this.y = PAGE_H - 28;
  }

  box(x: number, yTop: number, w: number, h: number, thickness = 0.75): void {
    this.page.drawRectangle({ x, y: yTop - h, width: w, height: h, borderColor: BLACK, borderWidth: thickness });
  }

  hline(x: number, y: number, w: number, thickness = 0.5): void {
    this.page.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness, color: BLACK });
  }

  vline(x: number, yTop: number, h: number, thickness = 0.5): void {
    this.page.drawLine({ start: { x, y: yTop }, end: { x, y: yTop - h }, thickness, color: BLACK });
  }

  text(s: string, x: number, baseline: number, opts: { bold?: boolean; size?: number } = {}): number {
    const font = opts.bold ? this.fonts.bold : this.fonts.regular;
    const size = opts.size ?? LABEL;
    this.page.drawText(s, { x, y: baseline, size, font, color: BLACK });
    return font.widthOfTextAtSize(s, size);
  }

  /** Wrapped paragraph starting with its first baseline `size` below yTop. Returns height used. */
  para(s: string, x: number, yTop: number, width: number, opts: { bold?: boolean; size?: number } = {}): number {
    const font = opts.bold ? this.fonts.bold : this.fonts.regular;
    const size = opts.size ?? LABEL;
    const leading = size * 1.18;
    const lines = wrap(s, font, size, width);
    lines.forEach((line, i) => this.text(line, x, yTop - size - i * leading, opts));
    return lines.length * leading;
  }

  /** Paragraph with a bold lead-in followed by regular text, wrapped together. */
  mixedPara(bold: string, rest: string, x: number, yTop: number, width: number, size: number): number {
    const leading = size * 1.18;
    const { bold: fb, regular: fr } = this.fonts;
    const boldW = fb.widthOfTextAtSize(bold, size);
    // Wrap the rest with the first line shortened by the bold lead-in.
    const words = rest.trim().split(/\s+/);
    let line = '';
    let lineNo = 0;
    let avail = width - boldW - fr.widthOfTextAtSize('  ', size);
    this.text(bold, x, yTop - size, { bold: true, size });
    let lineX = x + boldW + fr.widthOfTextAtSize('  ', size);
    for (const word of words) {
      const cand = line ? `${line} ${word}` : word;
      if (fr.widthOfTextAtSize(cand, size) <= avail) {
        line = cand;
        continue;
      }
      this.text(line, lineX, yTop - size - lineNo * leading, { size });
      lineNo++;
      line = word;
      lineX = x;
      avail = width;
    }
    if (line) this.text(line, lineX, yTop - size - lineNo * leading, { size });
    return (lineNo + 1) * leading;
  }

  value(s: string, rect: Rect, multiline = false, maxSize = 9.5): void {
    drawFitted(this.page, s, rect, this.fonts.regular, { multiline, maxSize, minSize: 5.5 });
  }
}

/** The person the health declaration is about. */
export interface Tg23Person {
  surname: string;
  forenames: string;
  dob: string;
  gender: string;
}

export function drawTg23Page(
  doc: PDFDocument,
  person: Tg23Person,
  condition: Condition,
  fonts: Fonts,
  signature: PDFImage | null,
  signer: { sig: Signature | null; adult: boolean },
): PDFPage {
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const p = new Pen(page, fonts);
  const { bold, regular } = fonts;

  // Header
  const hw = regular.widthOfTextAtSize(TEXT.header, 10);
  p.text(TEXT.header, (PAGE_W - hw) / 2, p.y - 10, { size: 10 });
  p.text(TEXT.formNo, X1 - regular.widthOfTextAtSize(TEXT.formNo, 10), p.y - 10, { size: 10 });
  p.y -= 26;
  const tw = bold.widthOfTextAtSize(TEXT.title, 12);
  p.text(TEXT.title, (PAGE_W - tw) / 2, p.y - 6, { bold: true, size: 12 });
  p.y -= 14;

  // Row 1: Surname | Forename(s) | Date of Birth | Gender
  {
    const h = 30;
    const cols: [string, number, string][] = [
      ['Surname', 185, person.surname.toUpperCase()],
      ['Forename(s)', 175, person.forenames],
      ['Date of Birth', 90, ukDate(person.dob)],
      ['Gender', W - 450, person.gender],
    ];
    p.box(X0, p.y, W, h, 1);
    let x = X0;
    cols.forEach(([label, w, val], i) => {
      if (i > 0) p.vline(x, p.y, h);
      p.text(label, x + PAD, p.y - LABEL - 2, { bold: true });
      p.value(val, { x: x + 2, y: p.y - h + 2, width: w - 4, height: h - LABEL - 6 });
      x += w;
    });
    p.y -= h + 5;
  }

  // Info box
  {
    const inner = W - PAD * 2;
    let h = PAD;
    h += p.para(TEXT.requiredIntro, X0 + PAD, p.y - h, inner, { bold: true });
    h += 5;
    h += p.para(TEXT.conditionList, X0 + PAD, p.y - h, inner);
    h += 5;
    h += p.para(TEXT.separateForm, X0 + PAD, p.y - h, inner, { bold: true });
    h += PAD + 1;
    p.box(X0, p.y, W, h, 1);
    p.y -= h + 5;
  }

  // Condition declared
  {
    const h = 28;
    p.box(X0, p.y, W, h, 1);
    const lw = p.text(TEXT.conditionDeclared, X0 + PAD, p.y - LABEL - 2, { bold: true });
    p.value(condition.condition, { x: X0 + PAD + lw + 4, y: p.y - h + 2, width: W - lw - PAD * 2 - 6, height: h - 4 }, true);
    p.y -= h + 5;
  }

  // Medications table
  {
    const headH = 14;
    const rowH = 16;
    const widths = [190, 170, W - 360];
    const h = headH * 2 + rowH * MAX_MEDICATIONS;
    p.box(X0, p.y, W, h, 1);
    const mw = bold.widthOfTextAtSize(TEXT.medications, LABEL);
    p.text(TEXT.medications, X0 + (W - mw) / 2, p.y - LABEL - 2, { bold: true });
    p.hline(X0, p.y - headH, W);
    let x = X0;
    widths.forEach((w, i) => {
      if (i > 0) p.vline(x, p.y - headH, h - headH);
      p.text(TEXT.medCols[i], x + PAD, p.y - headH - LABEL - 2, { bold: true });
      x += w;
    });
    for (let r = 0; r < MAX_MEDICATIONS; r++) {
      const top = p.y - headH * 2 - r * rowH;
      p.hline(X0, top, W, r === 0 ? 0.5 : 0.25);
      const med = condition.medications[r];
      if (!med) continue;
      let cx = X0;
      [med.name, med.dosage, med.storage].forEach((v, i) => {
        p.value(v, { x: cx + 2, y: top - rowH + 1, width: widths[i] - 4, height: rowH - 2 }, false, 9);
        cx += widths[i];
      });
    }
    p.y -= h + 5;
  }

  // Effect of condition
  {
    const area = 40;
    const sect = LABEL + 6 + area;
    const h = sect * 2;
    p.box(X0, p.y, W, h, 1);
    p.text(TEXT.routine, X0 + PAD, p.y - LABEL - 2, { bold: true });
    p.value(condition.affectedRoutine, { x: X0 + PAD, y: p.y - sect + 2, width: W - PAD * 2, height: area }, true);
    p.hline(X0, p.y - sect, W);
    p.text(TEXT.strenuous, X0 + PAD, p.y - sect - LABEL - 2, { bold: true });
    p.value(condition.affectedStrenuous, { x: X0 + PAD, y: p.y - h + 2, width: W - PAD * 2, height: area }, true);
    p.y -= h + 5;
  }

  // Advice + additional info
  {
    const area = 46;
    let h = 0;
    const top = p.y;
    p.text(TEXT.advice, X0 + PAD, top - LABEL - 2, { bold: true });
    h += LABEL + 5;
    const answer = condition.soughtAdvice === 'yes' ? 'Yes' : condition.soughtAdvice === 'no' ? 'No' : '';
    p.value(answer, { x: X0 + PAD, y: top - h - 13, width: 80, height: 13 });
    h += 15;
    p.text(TEXT.adviceDetails, X0 + PAD, top - h - LABEL - 2, { bold: true });
    h += LABEL + 4;
    p.value(condition.soughtAdvice === 'yes' ? condition.adviceDetails : '', { x: X0 + PAD, y: top - h - area, width: W - PAD * 2, height: area }, true);
    h += area + 3;
    p.hline(X0, top - h, W);
    p.text(TEXT.additional, X0 + PAD, top - h - LABEL - 2, { bold: true });
    h += LABEL + 4;
    p.value(condition.additionalInfo, { x: X0 + PAD, y: top - h - area, width: W - PAD * 2, height: area }, true);
    h += area + 3;
    p.box(X0, top, W, h, 1);
    p.y -= h + 5;
  }

  // Declaration
  {
    const top = p.y;
    const inner = W - PAD * 2;
    const size = 8.5;
    let h = PAD;
    p.text(TEXT.declaration, X0 + PAD, top - h - LABEL, { bold: true });
    h += LABEL + 3;
    h += p.para(TEXT.decl1, X0 + PAD, top - h, inner, { size });
    h += 4;
    h += p.para(TEXT.decl2, X0 + PAD, top - h, inner, { size });
    h += 4;
    h += p.mixedPara(TEXT.decl3Bold, TEXT.decl3, X0 + PAD, top - h, inner, size);
    h += 3;

    // Signature columns
    const colTop = top - h;
    const colH = 78;
    const half = W / 2;
    p.hline(X0, colTop, W);
    p.vline(X0 + half, colTop, colH);
    const { sig, adult } = signer;

    const column = (x: number, heading: string, nameLabel: readonly string[], active: boolean) => {
      const cw = half - PAD * 2;
      p.text(heading, x + PAD, colTop - LABEL - 2, { bold: true, size: 8.5 });
      const nlw = p.text(nameLabel[0], x + PAD, colTop - 24, { bold: true, size: 8.5 });
      p.text(nameLabel[1], x + PAD + nlw, colTop - 24, { size: 8.5 });
      const nameLineY = colTop - 44;
      p.hline(x + PAD, nameLineY, cw - 10, 0.5);
      const sigLineY = colTop - colH + 8;
      const sw = p.text('Signature:', x + PAD, sigLineY + 1, { bold: true, size: 8.5 });
      const sigX = x + PAD + sw + 3;
      const sigW = cw - sw - 90;
      p.hline(sigX, sigLineY, sigW, 0.5);
      const dx = sigX + sigW + 6;
      const dw = p.text('Date:', dx, sigLineY + 1, { bold: true, size: 8.5 });
      p.hline(dx + dw + 3, sigLineY, x + half - PAD - (dx + dw + 3) - 4, 0.5);
      if (active && sig) {
        p.value(sig.name.toUpperCase(), { x: x + PAD, y: nameLineY + 1, width: cw - 10, height: 13 });
        if (signature) drawSignature(page, signature, { x: sigX, y: sigLineY, width: sigW, height: 22 });
        p.value(ukDate(sig.date), { x: dx + dw + 3, y: sigLineY + 1, width: 60, height: 11 }, false, 9);
      }
    };
    column(X0, TEXT.under18, TEXT.parentName, !adult);
    column(X0 + half, TEXT.over18, TEXT.cadetName, adult);

    h += colH;
    p.box(X0, top, W, h, 1);
    p.y -= h + 4;
  }

  // Data Protection Act
  {
    const size = 7.5;
    p.text(TEXT.dpaTitle, X0, p.y - size, { bold: true, size });
    p.y -= size + 2;
    p.y -= p.para(TEXT.dpa, X0, p.y, W, { size, bold: true });
    p.y -= 1;
    p.text(TEXT.dpaLinks, X0, p.y - size, { size });
  }

  // Footer
  const fw = regular.widthOfTextAtSize(TEXT.footer, 9);
  p.text(TEXT.footer, (PAGE_W - fw) / 2, 30, { size: 9 });
  const ver = `Version:  ${TG23_VERSION}`;
  p.text(ver, X1 - regular.widthOfTextAtSize(ver, 9), 30, { size: 9 });

  if (p.y < 44) throw new Error(`TG Form 23 layout overflowed the page (y=${p.y.toFixed(1)})`);
  return page;
}
