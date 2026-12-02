import { PDFDocument, PDFFont, PDFImage, PDFPage } from 'pdf-lib';
import { CONFIG } from '../config';
import { FormData, cadetSignsOwnForm, dateBoxes, normaliseNi, ukDate } from '../model';
import { Rect, drawFitted } from './text';

/**
 * Mapping from TG Form 21 (v6.0) AcroForm field names to our data.
 * The official PDF uses generic names (Text1..Text48); the meaning of each was
 * established from its position on the page. If HQ issues a new version, re-check
 * this map (the weekly form-check workflow will flag the change).
 */
export const TG21_FIELDS = {
  activity: 'Text1',
  location: 'Text2',
  dateFrom: 'Text3',
  dateTo: 'Text4',
  rank: 'Text5',
  surname: 'Text6',
  forenames: 'Text7',
  dob: 'Text8',
  gender: 'Text9',
  unit: 'Text10',
  wing: 'Text11',
  nationality: 'Text12',
  religion: 'Text13',
  religiousNeeds: 'Text14',
  dietary: 'Text15',
  nokName: 'Text16',
  nokRelationship: 'Text17',
  homeAddress: 'Text18',
  homePhone: 'Text19',
  mobilePhone: 'Text20',
  email: 'Text21',
  altContact: 'Text22',
  niBoxes: ['Text23', 'Text24', 'Text25', 'Text26', 'Text27', 'Text28', 'Text29', 'Text30', 'Text31'],
  nhsNumber: 'Text32',
  surgery: 'Text33',
  doctorName: 'Text34',
  doctorAddress: 'Text35',
  doctorPhone: 'Text36',
  form23Count: 'Text37',
  parentName: 'Text38',
  cadetName: 'Text39',
  parentDate: ['Text43', 'Text44', 'Text45'],
  cadetDate: ['Text46', 'Text47', 'Text48'],
} as const;

/** Areas with no form field in the official PDF (PDF points, origin bottom-left). */
export const TG21_AREAS = {
  dbs: { x: 395, y: 657, width: 167, height: 11 },
  fsmSignature: { x: 420, y: 504, width: 135, height: 24 },
  parentSignature: { x: 82, y: 85, width: 100, height: 20 },
  cadetSignature: { x: 350, y: 95, width: 105, height: 19 },
} satisfies Record<string, Rect>;

const MULTILINE = new Set<string>([
  TG21_FIELDS.homeAddress,
  TG21_FIELDS.altContact,
  TG21_FIELDS.doctorAddress,
]);

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

/** Read field rectangles from the template, then remove the fields so the output is flat. */
function takeFieldRects(doc: PDFDocument): Map<string, Rect> {
  const form = doc.getForm();
  const rects = new Map<string, Rect>();
  for (const field of form.getFields()) {
    const widget = field.acroField.getWidgets()[0];
    if (widget) rects.set(field.getName(), widget.getRectangle());
  }
  for (const field of form.getFields()) form.removeField(field);
  return rects;
}

export function fillTg21(
  doc: PDFDocument,
  page: PDFPage,
  data: FormData,
  fonts: Fonts,
  signature: PDFImage | null,
): void {
  const rects = takeFieldRects(doc);
  const put = (name: string, value: string, opts: { center?: boolean; maxSize?: number } = {}) => {
    const rect = rects.get(name);
    if (!rect) throw new Error(`TG Form 21 template is missing field ${name} — has the form changed?`);
    drawFitted(page, value, rect, fonts.regular, {
      multiline: MULTILINE.has(name),
      align: opts.center ? 'center' : 'left',
      maxSize: opts.maxSize ?? 9,
      padding: opts.center ? 0 : 1.5,
    });
  };

  const { activity: a, cadet: c, contacts: k, medical: m } = data;
  const f = TG21_FIELDS;

  put(f.activity, a.name);
  put(f.location, a.location);
  put(f.dateFrom, ukDate(a.dateFrom));
  put(f.dateTo, ukDate(a.dateTo));

  put(f.rank, c.rank);
  put(f.surname, c.surname.toUpperCase());
  put(f.forenames, c.forenames);
  put(f.dob, ukDate(c.dob));
  put(f.gender, c.gender);
  put(f.unit, CONFIG.unit);
  put(f.wing, CONFIG.wing);
  put(f.nationality, c.nationality);
  put(f.religion, c.religion);
  put(f.religiousNeeds, c.religiousNeeds);
  put(f.dietary, c.dietary);
  if (c.dbsNumber) drawFitted(page, c.dbsNumber, TG21_AREAS.dbs, fonts.regular, { maxSize: 9 });

  put(f.nokName, k.nokName);
  put(f.nokRelationship, k.nokRelationship);
  put(f.homeAddress, k.homeAddress);
  put(f.homePhone, k.homePhone);
  put(f.mobilePhone, k.mobilePhone);
  put(f.email, k.email);
  put(f.altContact, k.altContact);

  if (data.fsm.claim) {
    const ni = normaliseNi(data.fsm.niNumber);
    f.niBoxes.forEach((name, i) => put(name, ni[i] ?? '', { center: true }));
    if (signature) drawSignature(page, signature, TG21_AREAS.fsmSignature);
  }

  put(f.nhsNumber, m.nhsNumber);
  put(f.surgery, m.surgery);
  put(f.doctorName, m.doctorName);
  put(f.doctorAddress, m.doctorAddress);
  put(f.doctorPhone, m.doctorPhone);

  put(f.form23Count, String(data.conditions.length), { center: true, maxSize: 16 });

  const sig = data.signature;
  if (sig) {
    const adult = cadetSignsOwnForm(c.dob, sig.date);
    const nameField = adult ? f.cadetName : f.parentName;
    const dateFields = adult ? f.cadetDate : f.parentDate;
    put(nameField, sig.name.toUpperCase());
    dateBoxes(sig.date).forEach((v, i) => put(dateFields[i], v, { center: true }));
    if (signature) drawSignature(page, signature, adult ? TG21_AREAS.cadetSignature : TG21_AREAS.parentSignature);
  }
}

/** Draw a signature image scaled to fit inside a box, sitting on its bottom edge. */
export function drawSignature(page: PDFPage, img: PDFImage, box: Rect): void {
  const scale = Math.min(box.width / img.width, box.height / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, { x: box.x, y: box.y, width: w, height: h });
}
