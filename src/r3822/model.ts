import { ageOn } from '../model';

/** RAFAC Form 3822A (Consent Certificate, v13.0) and 3822H (Health Declaration, v6.0). */

export type YesNo = 'yes' | 'no' | '';
export type Severity = 'mild' | 'moderate' | 'severe' | '';

export interface Address {
  property: string;
  street: string;
  area: string;
  town: string;
  county: string;
  country: string;
  postcode: string;
}

export interface Contact {
  title: string;
  fullName: string;
  relationship: string;
  sameAddress: boolean;
  address: Address;
  mobile: string;
  home: string;
  email1: string;
  email2: string;
}

export interface HealthCondition {
  name: string;
  severity: Severity;
  soughtAdvice: YesNo;
  routine: string;
  strenuous: string;
  control: string;
  medName: string;
  medDosage: string;
  medStorage: string;
}

export interface Allergy {
  has: boolean;
  auto: YesNo;
  severity: Severity;
}

export interface Health {
  conditions: Record<string, boolean>;
  ehc: YesNo;
  ehcCopy: YesNo;
  details: HealthCondition[];
  allergies: Record<string, Allergy>;
  allergyOther: string;
  diet: Record<string, boolean>;
  dietOther: string;
}

export interface R3822Data {
  /** joining = 3822A (+ 3822H if there are medical matters); health = 3822H only. */
  mode: 'joining' | 'health';
  cadet: {
    fullName: string;
    dob: string;
    religion: string;
    nationality: string;
    gender: string;
    genderOther: string;
    pronoun: string;
    ethnicity: string;
    externalAgency: YesNo;
    address: Address;
    mobile: string;
    home: string;
    email1: string;
    email2: string;
    /** Previous youth organisations (ticked = yes, unticked = no on the form). */
    youth: Record<string, boolean>;
    otherOrg: string;
  };
  nok: Contact & { hasPR: YesNo };
  extra: Contact & { include: YesNo };
  consents: Record<ConsentKey, YesNo>;
  hasMedical: YesNo;
  /** schoolChoice is one of SCHOOLS, or 'other' with the name typed in school. */
  additional: { schoolChoice: string; school: string; heard: string; reason: string };
  health: Health;
}

// ---------------------------------------------------------------------------
// Option lists (labels exactly as on the forms)
// ---------------------------------------------------------------------------

export const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'pnts', label: 'Prefer not to say' },
  { value: 'other', label: 'Other' },
];

export const PRONOUNS = [
  { value: 'he', label: 'He/Him' },
  { value: 'she', label: 'She/Her' },
  { value: 'they', label: 'They/Them' },
];

export const ETHNICITIES: { value: string; label: string; group: string; field: string }[] = [
  { group: 'White', value: 'white_british', label: 'English / Welsh / Scottish / Northern Irish / British', field: 'Ethnicity_1' },
  { group: 'White', value: 'white_irish', label: 'Irish', field: 'Ethnicity_2' },
  { group: 'White', value: 'white_traveller', label: 'Gypsy or Irish Traveller', field: 'Ethnicity_3' },
  { group: 'White', value: 'white_other', label: 'Any other White background', field: 'Ethnicity_4' },
  { group: 'Asian / Asian British', value: 'asian_indian', label: 'Indian', field: 'Ethnicity_5' },
  { group: 'Asian / Asian British', value: 'asian_pakistani', label: 'Pakistani', field: 'Ethnicity_6' },
  { group: 'Asian / Asian British', value: 'asian_bangladeshi', label: 'Bangladeshi', field: 'Ethnicity_7' },
  { group: 'Asian / Asian British', value: 'asian_chinese', label: 'Chinese', field: 'Ethnicity_8' },
  { group: 'Asian / Asian British', value: 'asian_other', label: 'Any other Asian background', field: 'Ethnicity_10' },
  { group: 'Black / African / Caribbean / Black British', value: 'black_african', label: 'African', field: 'Ethnicity_13' },
  { group: 'Black / African / Caribbean / Black British', value: 'black_caribbean', label: 'Caribbean', field: 'Ethnicity_14' },
  {
    group: 'Black / African / Caribbean / Black British',
    value: 'black_other',
    label: 'Any other Black / African / Caribbean background',
    field: 'Ethnicity_15',
  },
  { group: 'Mixed / Multiple ethnic groups', value: 'mixed_wba', label: 'White and Black African', field: 'Ethnicity_16' },
  { group: 'Mixed / Multiple ethnic groups', value: 'mixed_wbc', label: 'White and Black Caribbean', field: 'Ethnicity_17' },
  { group: 'Mixed / Multiple ethnic groups', value: 'mixed_wa', label: 'White and Asian', field: 'Ethnicity_18' },
  { group: 'Mixed / Multiple ethnic groups', value: 'mixed_other', label: 'Any other Mixed / Multiple ethnic background', field: 'Ethnicity_19' },
  { group: 'Other ethnic group', value: 'other_arab', label: 'Arab', field: 'Ethnicity_11' },
  { group: 'Other ethnic group', value: 'other_any', label: 'Any other ethnic group', field: 'Ethnicity_12' },
  { group: 'Prefer not to say', value: 'pnts', label: 'Prefer not to say', field: 'Ethnicity_PNTS' },
];

export const YOUTH_ORGS: { key: string; label: string; field: string }[] = [
  { key: 'atc', label: 'Air Training Corps', field: '1d_ATC' },
  { key: 'acf', label: 'Army Cadet Force', field: '1d_ACF' },
  { key: 'bbgg', label: 'Boys Brigade or Girl Guides', field: '1d_BBGG' },
  { key: 'ccf', label: 'Combined Cadet Force', field: '1d_CCF' },
  { key: 'scc', label: 'Sea Cadet Corps', field: '1d_SCC' },
  { key: 'sas', label: 'Scouts, Air Scouts or Sea Scouts', field: '1d_SAS' },
  { key: 'vcc', label: 'Volunteer Cadet Corps', field: '1d_VCC' },
];

export type ConsentKey =
  | 'photo'
  | 'fly1'
  | 'fly2'
  | 'fly3'
  | 'fly4'
  | 'lfmt'
  | 'phys'
  | 'lowerRisk'
  | 'medInform'
  | 'transport'
  | 'medicalTreatment'
  | 'contactShare';

export const CONSENTS: Record<ConsentKey, { label: string; field: string }> = {
  photo: { label: 'I consent to my child’s images being used to promote the RAF Air Cadets', field: 'Photo' },
  fly1: { label: 'British military light aircraft and gliders for the purposes of air experience and instruction', field: 'Flying_1' },
  fly2: { label: 'British military gliders and powered aircraft on their own as a solo pilot', field: 'Flying_2' },
  fly3: { label: 'British military passenger transport aircraft and helicopters', field: 'Flying_3' },
  fly4: { label: 'Other types of British Military aircraft including high performance jets', field: 'Flying_4' },
  lfmt: {
    label: 'I consent to my child participating in Initial Weapon Training and Live Firing Marksmanship Training using Cadet Weapon Systems',
    field: 'LFMT',
  },
  phys: { label: 'I consent to my child participating in strenuous physical activities', field: 'Phys' },
  lowerRisk: {
    label:
      'I consent to my child participating in lower risk events and I understand that TG21 Cadet Activities Consent Forms and Health Declarations are not required for these types of events',
    field: 'Lower_Risk',
  },
  medInform: {
    label: 'I understand that if my child has a relevant medical condition, I will inform the unit of this, and complete Health Declaration form(s) as required',
    field: 'Medical_Inform',
  },
  transport: {
    label:
      'I consent to my child being transported to, from and during RAF Air Cadets events and activities by contracted services such as coaches or minibuses and unit owned or private vehicles driven by Cadet Forces Adult Volunteers, Parents of other cadets, Permanent Staff or Staff Cadets (aged over 18 years)',
    field: 'Transport',
  },
  medicalTreatment: {
    label:
      'I consent to the Officer in Charge, or their appointed representative, to act as the person responsible should my child have to undergo medical treatment including any emergency operation to which I am unable to physically give consent',
    field: 'Medical_Treatment',
  },
  contactShare: {
    label: 'I agree to the RAF Air Cadets sharing my contact details through the Cadet Forces MIS and using these details to contact me',
    field: 'Contact',
  },
};

/** 3822H Section 2 tick boxes: key → [label, field name]. */
export const H_CONDITIONS: { key: string; label: string; field: string }[] = [
  { key: 'asthma', label: 'Asthma', field: 'Asthma' },
  { key: 'back', label: 'Back injury', field: 'Back Injury' },
  { key: 'concentration', label: 'Concentration problems', field: 'Concentration' },
  { key: 'diabetes', label: 'Diabetes', field: 'Diabeties' },
  { key: 'epilepsy', label: 'Epilepsy', field: 'Epilepsy' },
  { key: 'eyesight', label: 'Eyesight', field: 'Eyesight' },
  { key: 'fractures', label: 'Fractures', field: 'Fractures' },
  { key: 'hearing', label: 'Hearing', field: 'Hearing' },
  { key: 'objects', label: 'Inability to move everyday objects', field: 'Inability to move objects' },
  { key: 'incontinence', label: 'Incontinence', field: 'Incontinence' },
  { key: 'learning', label: 'Learning difficulties (e.g. dyslexia, ADHD, dyspraxia, autism)', field: 'Learning Difficulties' },
  { key: 'dexterity', label: 'Manual dexterity', field: 'Manual Dexterity' },
  { key: 'memory', label: 'Memory', field: 'Memory' },
  { key: 'migraine', label: 'Migraine', field: 'Migraine' },
  { key: 'mobility', label: 'Mobility problems', field: 'Mobility problems' },
  { key: 'coordination', label: 'Physical coordination', field: 'Physical coordination' },
  { key: 'rheumatic', label: 'Rheumatic fever', field: 'Rheumatic Fever' },
  { key: 'speech', label: 'Speech', field: 'Speech' },
  { key: 'mental', label: 'Mental health', field: 'Mental Health' },
  { key: 'other', label: 'Other', field: 'Section2Other' },
];

/** 3822H Section 3 allergies and the field names of their boxes (the official names are inconsistent). */
export const ALLERGIES: { key: string; label: string; tick: string; auto: string; sev: string }[] = [
  { key: 'animal', label: 'Animal skin / hair', tick: 'Animal Skin / Hair', auto: 'Animal Skin / Hair - Auto', sev: 'Animal Skin / Hair' },
  { key: 'dust', label: 'Dust mites', tick: 'Dust Mites', auto: 'Dust Mites - Auto', sev: 'Dust Mites' },
  { key: 'hayfever', label: 'Hay fever / pollen', tick: 'Hayfever', auto: 'Hayfever - Auto', sev: 'Hayfever' },
  { key: 'chemicals', label: 'Household chemicals', tick: 'Household Chemicals', auto: 'Household Chemicals - Auto', sev: 'Household Chemicals' },
  { key: 'insects', label: 'Insect bites / stings', tick: 'Insect Stings', auto: 'Insect Stings - Auto', sev: 'Insect Stings' },
  { key: 'lactose', label: 'Lactose', tick: 'Lactose', auto: 'Lactose - Auto', sev: 'Lactose' },
  { key: 'latex', label: 'Latex', tick: 'Latex', auto: 'Latex - Auto', sev: 'Latex' },
  { key: 'medicines', label: 'Medicines', tick: 'Medicines', auto: 'Medicines  - Auto', sev: 'Medicines' },
  { key: 'mould', label: 'Mould', tick: 'Mould', auto: 'Mould - Auto', sev: 'Mould' },
  { key: 'nut', label: 'Nut', tick: 'Nut', auto: 'Nut - Auto', sev: 'Nut' },
  { key: 'penicillin', label: 'Penicillin', tick: 'Penicillin', auto: 'Penicillin - Auto', sev: 'Penicillin' },
  { key: 'seafood', label: 'Sea food', tick: 'Sea Food', auto: 'Sea Food - Auto', sev: 'Sea Food' },
  { key: 'wheat', label: 'Wheat', tick: 'Wheat', auto: 'Wheat - Auto', sev: 'Wheat' },
  { key: 'other', label: 'Other', tick: 'Section3Other', auto: 'Other - Auto', sev: 'Other' },
];

export const DIETS: { key: string; label: string; field: string }[] = [
  { key: 'vegetarian', label: 'Vegetarian', field: 'Vegetarian' },
  { key: 'vegan', label: 'Vegan', field: 'Vegan' },
  { key: 'halal', label: 'Halal', field: 'Halal' },
  { key: 'kosher', label: 'Kosher', field: 'Kosher' },
  { key: 'gluten', label: 'Gluten free', field: 'Gluton Free' },
  { key: 'lactose', label: 'Lactose free', field: 'Lactose Free' },
  { key: 'other', label: 'Other', field: 'Section4Other' },
];

/** Isle of Man secondary schools (five state schools and King William's College), plus home schooling. */
export const SCHOOLS: { value: string; label: string }[] = [
  { value: 'ballakermeen', label: 'Ballakermeen High School' },
  { value: 'castle-rushen', label: 'Castle Rushen High School' },
  { value: 'qe2', label: 'Queen Elizabeth II High School' },
  { value: 'ramsey', label: 'Ramsey Grammar School' },
  { value: 'st-ninians', label: 'St Ninian’s High School' },
  { value: 'kwc', label: 'King William’s College' },
  { value: 'home', label: 'Home schooled' },
  { value: 'other', label: 'Other school' },
];

/** The school name as it goes on the form. */
export function schoolName(d: R3822Data): string {
  const a = d.additional;
  if (a.schoolChoice === 'other' || !a.schoolChoice) return a.school;
  return SCHOOLS.find((s) => s.value === a.schoolChoice)?.label ?? a.school;
}

/** The 3822H has room for two conditions; further conditions go on additional 3822H forms. */
export const CONDITIONS_PER_3822H = 2;

// ---------------------------------------------------------------------------

export function emptyAddress(): Address {
  return { property: '', street: '', area: '', town: '', county: '', country: 'United Kingdom', postcode: '' };
}

function emptyContact(): Contact {
  return { title: '', fullName: '', relationship: '', sameAddress: true, address: emptyAddress(), mobile: '', home: '', email1: '', email2: '' };
}

export function emptyHealthCondition(): HealthCondition {
  return { name: '', severity: '', soughtAdvice: '', routine: '', strenuous: '', control: '', medName: '', medDosage: '', medStorage: '' };
}

export function emptyR3822(mode: R3822Data['mode']): R3822Data {
  return {
    mode,
    cadet: {
      fullName: '',
      dob: '',
      religion: '',
      nationality: 'British',
      gender: '',
      genderOther: '',
      pronoun: '',
      ethnicity: '',
      externalAgency: '',
      address: emptyAddress(),
      mobile: '',
      home: '',
      email1: '',
      email2: '',
      youth: Object.fromEntries(YOUTH_ORGS.map((o) => [o.key, false])),
      otherOrg: '',
    },
    nok: { ...emptyContact(), hasPR: '' },
    extra: { ...emptyContact(), include: '' },
    consents: Object.fromEntries(Object.keys(CONSENTS).map((k) => [k, ''])) as Record<ConsentKey, YesNo>,
    hasMedical: mode === 'health' ? 'yes' : '',
    additional: { schoolChoice: '', school: '', heard: '', reason: '' },
    health: {
      conditions: Object.fromEntries(H_CONDITIONS.map((c) => [c.key, false])),
      ehc: '',
      ehcCopy: '',
      details: [],
      allergies: Object.fromEntries(ALLERGIES.map((a) => [a.key, { has: false, auto: '', severity: '' }])),
      allergyOther: '',
      diet: Object.fromEntries(DIETS.map((d) => [d.key, false])),
      dietOther: '',
    },
  };
}

/** True when a 3822H is part of the submission. */
export function includesHealth(d: R3822Data): boolean {
  return d.mode === 'health' || d.hasMedical === 'yes';
}

/** 3822H: cadets aged 16 or over on the date of signature sign the health declaration themselves. */
export function cadetSigns3822H(dob: string, signatureDate: string): boolean {
  const age = ageOn(dob, signatureDate);
  return age !== null && age >= 16;
}

/** Number of 3822H forms needed (at least one when a health declaration is included). */
export function healthFormCount(d: R3822Data): number {
  if (!includesHealth(d)) return 0;
  return Math.max(1, Math.ceil(d.health.details.length / CONDITIONS_PER_3822H));
}

export function addressOf(d: R3822Data, who: 'nok' | 'extra'): Address {
  return d[who].sameAddress ? d.cadet.address : d[who].address;
}
