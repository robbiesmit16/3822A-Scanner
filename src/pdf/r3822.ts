import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFImage, rgb } from 'pdf-lib';
import { CONFIG } from '../config';
import { Signature, dateBoxes, ukDate } from '../model';
import {
  ALLERGIES,
  CONDITIONS_PER_3822H,
  CONSENTS,
  ConsentKey,
  Contact,
  DIETS,
  ETHNICITIES,
  H_CONDITIONS,
  HealthCondition,
  R3822Data,
  YOUTH_ORGS,
  addressOf,
  cadetSigns3822H,
  healthFormCount,
  includesHealth,
  schoolName,
} from '../r3822/model';
import { Template, TemplateWriter, appendTemplate } from './template';

export { Template };

export interface R3822Assets {
  form3822A: Template;
  form3822H: Template;
  fontRegular: ArrayBuffer | Uint8Array;
}

export interface R3822Signatures {
  parent?: Signature;
  cadet?: Signature;
}

/** Field names on the 3822A for each contact block. */
const CONTACT_FIELDS = {
  cadet: {
    property: 'Property NameNumber',
    street: 'Street',
    area: 'Area',
    town: 'Town',
    county: 'County',
    country: 'Country',
    postcode: 'Country_2', // mislabelled on the official form: this is the Post Code box
    mobile: 'Mobile Phone',
    home: 'Home Phone',
    email1: 'Cadet Primary Email',
    email2: 'Cadet Secondary Email',
  },
  nok: {
    title: 'Title',
    fullName: 'Full Name',
    relationship: 'Relationship',
    property: 'Property NameNumber_2',
    street: 'Street_2',
    area: 'Area_2',
    town: 'Town_2',
    county: 'County_2',
    country: 'Country_3',
    postcode: 'Post Code',
    mobile: 'Mobile Phone_2',
    home: 'Home Phone_3',
    email1: 'Primary Email',
    email2: 'Secondary Email_2',
  },
  extra: {
    title: 'Additional_Contact_Title',
    fullName: 'Full Name_2',
    relationship: 'Relationship_2',
    property: 'Property NameNumber_3',
    street: 'Street_3',
    area: 'Area_3',
    town: 'Town_3',
    county: 'County_3',
    country: 'Country_4',
    postcode: 'Post Code_2',
    mobile: 'Mobile Phone_3',
    home: 'Home Phone_4',
    email1: 'Primary Email_2',
    email2: 'Secondary Email_3',
  },
} as const;

/** 3822H condition blocks: the second block's fields carry a "_2" suffix. */
const H_BLOCKS = [
  { suffix: '', sev: 'Cond1', advice: 0 },
  { suffix: '_2', sev: 'Cond2', advice: 1 },
] as const;

const H_TEXT = {
  name: 'Name of Condition',
  routine: 'Please explain how your child is affected by the condition during normal routine activitiesFurther Details',
  strenuous: 'Please explain how your child is affected by the condition during strenuous activitiesFurther Details',
  control: 'Is your child able to control their condition without the need for further interventionFurther Details',
  medName: 'Name of MedicationMedication',
  medDosage: 'Dosage  FrequencyMedication',
  medStorage: 'Storage RequirementsMedication',
  allergyOther: 'If you selected Other above please provide further informationOther',
  dietOther: 'If you selected Other above please provide further informationOther_2',
};

/** 3822A page 1: "Other (please specify)" for gender has no text box. */
const GENDER_OTHER_AREA = { x: 222, y: 652, width: 178, height: 14 };

export async function build3822(data: R3822Data, sigs: R3822Signatures, assets: R3822Assets, now = new Date()): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.registerFontkit(fontkit);
  const fonts = { regular: await out.embedFont(assets.fontRegular, { subset: true }) };
  const img = async (s?: Signature) => (s ? out.embedPng(s.png) : null);
  const parentSig = await img(sigs.parent);
  const cadetSig = await img(sigs.cadet);

  if (data.mode === 'joining') {
    const a = await appendTemplate(out, assets.form3822A, fonts);
    fill3822A(a, data, sigs.parent, parentSig);
  }
  if (includesHealth(data)) {
    const tpl = assets.form3822H;
    const count = healthFormCount(data);
    for (let k = 0; k < count; k++) {
      const h = await appendTemplate(out, tpl, fonts);
      const conditions = data.health.details.slice(k * CONDITIONS_PER_3822H, (k + 1) * CONDITIONS_PER_3822H);
      const adult = sigs.cadet && cadetSigns3822H(data.cadet.dob, sigs.cadet.date);
      fill3822H(h, data, conditions, adult ? { sig: sigs.cadet!, img: cadetSig, who: 'cadet' } : { sig: sigs.parent, img: parentSig, who: 'parent' });
    }
  }

  const stamp = `Completed and signed electronically on ${ukDate(isoLocal(now))} at ${hhmm(now)} for ${CONFIG.squadronName}.`;
  const pages = out.getPages();
  pages.forEach((page, i) =>
    page.drawText(`${stamp}  Page ${i + 1} of ${pages.length}.`, { x: 36, y: 10, size: 6.5, font: fonts.regular, color: rgb(0.35, 0.35, 0.35) }),
  );

  const forms = [data.mode === 'joining' ? 'RAFAC Form 3822A' : '', includesHealth(data) ? 'RAFAC Form 3822H' : ''].filter(Boolean).join(' & ');
  out.setTitle(forms);
  out.setSubject(data.mode === 'joining' ? 'RAF Air Cadets consent certificate' : 'RAF Air Cadets health declaration');
  out.setAuthor(CONFIG.squadronName);
  out.setCreator('440 Sqn forms (client-side)');
  out.setProducer('pdf-lib');
  out.setCreationDate(now);
  out.setModificationDate(now);
  return out.save();
}

function contact(w: TemplateWriter, which: 'cadet' | 'nok' | 'extra', data: R3822Data): void {
  const f = CONTACT_FIELDS[which];
  const src = which === 'cadet' ? data.cadet : (data[which] as Contact);
  const addr = which === 'cadet' ? data.cadet.address : addressOf(data, which);
  if ('title' in f) {
    const c = src as Contact;
    w.text(f.title, c.title);
    w.text(f.fullName, c.fullName);
    w.text(f.relationship, c.relationship);
  }
  w.text(f.property, addr.property);
  w.text(f.street, addr.street);
  w.text(f.area, addr.area);
  w.text(f.town, addr.town);
  w.text(f.county, addr.county);
  w.text(f.country, addr.country);
  w.text(f.postcode, addr.postcode.toUpperCase());
  w.text(f.mobile, src.mobile);
  w.text(f.home, src.home);
  w.text(f.email1, src.email1);
  w.text(f.email2, src.email2);
}

export function fill3822A(w: TemplateWriter, d: R3822Data, sig: Signature | undefined, sigImg: PDFImage | null): void {
  const c = d.cadet;
  // Section 1a
  w.text('Full Name of Child', c.fullName);
  w.text('DOB_af_date', ukDate(c.dob));
  w.text('Religion', c.religion);
  w.text('Nationality', c.nationality);
  w.tick('Gender_Male', c.gender === 'male');
  w.tick('Gender_Female', c.gender === 'female');
  w.tick('Gender_PNTS', c.gender === 'pnts');
  w.tick('Gender_Other', c.gender === 'other');
  if (c.gender === 'other') w.textAt(0, c.genderOther, GENDER_OTHER_AREA);
  w.tick('Pronoun_HeHim', c.pronoun === 'he');
  w.tick('Pronoun_SheHer', c.pronoun === 'she');
  w.tick('Pronoun_TheyThem', c.pronoun === 'they');
  const eth = ETHNICITIES.find((e) => e.value === c.ethnicity);
  if (eth) w.tick(eth.field);
  // Section 1b
  w.yesNo('External_Agency_Yes', 'External_Agency_No', c.externalAgency);
  // Section 1c
  contact(w, 'cadet', d);
  // Section 1d
  for (const o of YOUTH_ORGS) w.yesNo(`${o.field}_Yes`, `${o.field}_No`, c.youth[o.key] ? 'yes' : 'no');
  w.text('Other Youth Organisation', c.otherOrg);
  // Section 2a / 2b
  w.yesNo('PR_Yes', 'PR_No', d.nok.hasPR);
  contact(w, 'nok', d);
  if (d.extra.include === 'yes') contact(w, 'extra', d);
  // Sections 3 & 5 & 8 consents
  for (const [key, def] of Object.entries(CONSENTS) as [ConsentKey, { field: string }][]) {
    w.yesNo(`${def.field}_Yes`, `${def.field}_No`, d.consents[key]);
  }
  // Section 4
  w.yesNo('Medical_Allergies_Diet_Yes', 'Medical_Allergies_Diet_No', d.hasMedical);
  // Section 6
  w.text('School', schoolName(d));
  w.text('Where did you hear about the unit', d.additional.heard);
  w.text('Reason for joining', d.additional.reason);
  // Section 8 – signed by the person with parental responsibility
  if (sig) {
    w.text('Forename', sig.forename ?? '');
    w.text('Surname', sig.surname ?? '');
    w.image('Signature', sigImg);
    w.text('Date4_af_date', ukDate(sig.date));
  }
}

export function fill3822H(
  w: TemplateWriter,
  d: R3822Data,
  conditions: HealthCondition[],
  signer: { sig?: Signature; img: PDFImage | null; who: 'parent' | 'cadet' },
): void {
  const h = d.health;
  // Section 1
  w.text('Full Name of Child', d.cadet.fullName);
  const [dd, mm] = dateBoxes(d.cadet.dob);
  w.text('DD', dd, { center: true });
  w.text('MM', mm, { center: true });
  w.text('YYYY', d.cadet.dob.slice(0, 4), { center: true });
  // Section 2 / 2a
  for (const c of H_CONDITIONS) w.tick(c.field, h.conditions[c.key]);
  w.yesNo('EHC Yes', 'EHC No', h.ehc);
  if (h.ehc === 'yes') w.yesNo('EHC Provide Copy Yes', 'EHC Provide Copy No', h.ehcCopy);
  // Sections 2b / 2c
  conditions.forEach((c, i) => {
    const b = H_BLOCKS[i];
    w.text(`${H_TEXT.name}${b.suffix}`, c.name);
    w.tick(`${b.sev}Mild`, c.severity === 'mild');
    w.tick(`${b.sev}Moderate`, c.severity === 'moderate');
    w.tick(`${b.sev}Severe`, c.severity === 'severe');
    w.yesNo('Yes Sought Advice', 'No Not Sought Advice', c.soughtAdvice, b.advice);
    w.text(`${H_TEXT.routine}${b.suffix}`, c.routine);
    w.text(`${H_TEXT.strenuous}${b.suffix}`, c.strenuous);
    w.text(`${H_TEXT.control}${b.suffix}`, c.control);
    w.text(`${H_TEXT.medName}${b.suffix}`, c.medName);
    w.text(`${H_TEXT.medDosage}${b.suffix}`, c.medDosage);
    w.text(`${H_TEXT.medStorage}${b.suffix}`, c.medStorage);
  });
  // Section 3
  for (const a of ALLERGIES) {
    const v = h.allergies[a.key];
    if (!v?.has) continue;
    w.tick(a.tick);
    w.tick(a.auto, v.auto === 'yes');
    if (v.severity) w.tick(`${a.sev} - ${v.severity[0].toUpperCase()}${v.severity.slice(1)}`);
  }
  if (h.allergies.other?.has) w.text(H_TEXT.allergyOther, h.allergyOther);
  // Section 4
  for (const diet of DIETS) w.tick(diet.field, h.diet[diet.key]);
  if (h.diet.other) w.text(H_TEXT.dietOther, h.dietOther);
  // Section 5
  const s = signer.sig;
  if (s) {
    const [sd, sm] = dateBoxes(s.date);
    const p = signer.who === 'cadet' ? { f: 'Forename_2', s: 'Surname_2', sig: 'Cadet Signature', d: 'Cadet' } : { f: 'Forename', s: 'Surname', sig: 'Parent Signature', d: 'Parent' };
    w.text(p.f, s.forename ?? '');
    w.text(p.s, s.surname ?? '');
    w.image(p.sig, signer.img);
    w.text(`${p.d}_DD`, sd, { center: true });
    w.text(`${p.d}_MM`, sm, { center: true });
    w.text(`${p.d}_YYYY`, s.date.slice(0, 4), { center: true });
  }
}

function isoLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
