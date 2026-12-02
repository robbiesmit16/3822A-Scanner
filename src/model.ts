/** Data captured by the app. Lives in memory only — never persisted. */

export interface Activity {
  name: string;
  location: string;
  dateFrom: string; // ISO yyyy-mm-dd
  dateTo: string; // ISO yyyy-mm-dd
}

export interface Cadet {
  rank: string;
  surname: string;
  forenames: string;
  dob: string; // ISO
  gender: string;
  nationality: string;
  religion: string;
  religiousNeeds: string;
  dietary: string;
  dbsNumber: string;
}

export interface Contacts {
  nokName: string;
  nokRelationship: string;
  homeAddress: string;
  homePhone: string;
  mobilePhone: string;
  email: string;
  altContact: string;
}

export interface Medical {
  /** Isle of Man practice picked from the list (GP_PRACTICES id), 'other', or '' if not chosen. */
  practice: string;
  nhsNumber: string;
  surgery: string;
  doctorName: string;
  doctorAddress: string;
  doctorPhone: string;
}

export interface Medication {
  name: string;
  dosage: string;
  storage: string;
}

export interface Condition {
  condition: string;
  medications: Medication[];
  affectedRoutine: string;
  affectedStrenuous: string;
  soughtAdvice: 'yes' | 'no' | '';
  adviceDetails: string;
  additionalInfo: string;
}

export interface Signature {
  /** PNG bytes of the drawn signature. */
  png: Uint8Array;
  /** Printed full name. */
  name: string;
  forename?: string;
  surname?: string;
  /** ISO date of signature. */
  date: string;
}

export interface FormData {
  activity: Activity;
  cadet: Cadet;
  contacts: Contacts;
  medical: Medical;
  fsm: { claim: boolean; niNumber: string };
  conditions: Condition[];
  signature: Signature | null;
}

export const MAX_MEDICATIONS = 3;

export function emptyCondition(): Condition {
  return {
    condition: '',
    medications: [{ name: '', dosage: '', storage: '' }],
    affectedRoutine: '',
    affectedStrenuous: '',
    soughtAdvice: '',
    adviceDetails: '',
    additionalInfo: '',
  };
}

export function emptyForm(): FormData {
  return {
    activity: { name: '', location: '', dateFrom: '', dateTo: '' },
    cadet: {
      rank: 'Cdt',
      surname: '',
      forenames: '',
      dob: '',
      gender: '',
      nationality: 'British',
      religion: '',
      religiousNeeds: '',
      dietary: '',
      dbsNumber: '',
    },
    contacts: {
      nokName: '',
      nokRelationship: '',
      homeAddress: '',
      homePhone: '',
      mobilePhone: '',
      email: '',
      altContact: '',
    },
    medical: { practice: '', nhsNumber: '', surgery: '', doctorName: '', doctorAddress: '', doctorPhone: '' },
    fsm: { claim: false, niNumber: '' },
    conditions: [],
    signature: null,
  };
}

/** Parse an ISO yyyy-mm-dd string as a local calendar date (no TZ shift). */
function parts(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // Reject dates that don't exist, such as 31 February.
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return [y, mo, d];
}

/** Whole years between dob and on (both ISO dates). */
export function ageOn(dob: string, on: string): number | null {
  const a = parts(dob);
  const b = parts(on);
  if (!a || !b) return null;
  let age = b[0] - a[0];
  if (b[1] < a[1] || (b[1] === a[1] && b[2] < a[2])) age--;
  return age;
}

/** True when the cadet is 18 or over on the date of signature (they sign, not a parent). */
export function cadetSignsOwnForm(dob: string, signatureDate: string): boolean {
  const age = ageOn(dob, signatureDate);
  return age !== null && age >= 18;
}

/** True when the cadet will be 18 on or before the last day of the activity (DBS number needed). */
export function dbsRequired(dob: string, activityEnd: string): boolean {
  const age = ageOn(dob, activityEnd);
  return age !== null && age >= 18;
}

export function ukDate(iso: string): string {
  const p = parts(iso);
  if (!p) return '';
  return `${String(p[2]).padStart(2, '0')}/${String(p[1]).padStart(2, '0')}/${p[0]}`;
}

/** [dd, mm, yy] for the split date boxes on the forms. */
export function dateBoxes(iso: string): [string, string, string] {
  const p = parts(iso);
  if (!p) return ['', '', ''];
  return [String(p[2]).padStart(2, '0'), String(p[1]).padStart(2, '0'), String(p[0] % 100).padStart(2, '0')];
}

export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Normalise a UK National Insurance number: uppercase, no spaces. */
export function normaliseNi(ni: string): string {
  return ni.replace(/\s+/g, '').toUpperCase();
}

export const NI_PATTERN = /^[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z]\d{6}[A-D]$/;

/** NHS numbers have a mod-11 check digit. */
export function validNhsNumber(raw: string): boolean {
  const digits = raw.replace(/\s+/g, '');
  if (!/^\d{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  let check = 11 - (sum % 11);
  if (check === 11) check = 0;
  if (check === 10) return false;
  return check === Number(digits[9]);
}

/** e.g. "TG21_SMITH_Annual-Camp-2027_2027-07-10.pdf" — only what the email subject already shows. */
export function submissionFilename(data: FormData): string {
  const safe = (s: string) =>
    s
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 40);
  const parts = ['TG21', safe(data.cadet.surname.toUpperCase()), safe(data.activity.name), data.activity.dateFrom].filter(Boolean);
  return `${parts.join('_')}.pdf`;
}
