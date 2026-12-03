import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';
import { CONFIG } from '../config';
import { FormData, cadetSignsOwnForm, ukDate } from '../model';
import { fillTg21 } from './tg21';
import { drawTg23Page } from './tg23';

export interface Assets {
  tg21Template: ArrayBuffer | Uint8Array;
  fontRegular: ArrayBuffer | Uint8Array;
  fontBold: ArrayBuffer | Uint8Array;
}

/**
 * Build the submission: TG Form 21 followed by one TG Form 23 per declared condition.
 * Runs entirely in memory; nothing is sent anywhere.
 */
export async function buildSubmission(data: FormData, assets: Assets, now = new Date()): Promise<Uint8Array> {
  const doc = await PDFDocument.load(assets.tg21Template);
  doc.registerFontkit(fontkit);
  const fonts = {
    regular: await doc.embedFont(assets.fontRegular, { subset: true }),
    bold: await doc.embedFont(assets.fontBold, { subset: true }),
  };
  const signature = data.signature ? await doc.embedPng(data.signature.png) : null;

  const [tg21] = doc.getPages();
  fillTg21(doc, tg21, data, fonts, signature);
  const signer = { sig: data.signature, adult: data.signature ? cadetSignsOwnForm(data.cadet.dob, data.signature.date) : false };
  for (const condition of data.conditions) drawTg23Page(doc, data.cadet, condition, fonts, signature, signer);

  // Completion stamp on every page.
  const stamp =
    `Completed and signed electronically on ${ukDate(isoLocal(now))} at ${hhmm(now)} ` +
    `for ${CONFIG.squadronName}.`;
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const text = `${stamp}  Page ${i + 1} of ${pages.length}.`;
    page.drawText(text, { x: 36, y: 12, size: 6.5, font: fonts.regular, color: rgb(0.35, 0.35, 0.35) });
  });

  // Keep metadata free of personal data.
  doc.setTitle(`TG Form 21${data.conditions.length ? ' & 23' : ''} – ${data.activity.name}`);
  doc.setSubject('RAFAC activity consent and health declaration');
  doc.setAuthor(CONFIG.squadronName);
  doc.setCreator('440 Sqn TG Forms (client-side)');
  doc.setProducer('pdf-lib');
  doc.setKeywords([]);
  doc.setCreationDate(now);
  doc.setModificationDate(now);

  return doc.save();
}

export function isoLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
