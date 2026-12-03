import { FormData, MAX_MEDICATIONS, NI_PATTERN, ageOn, dbsRequired, normaliseNi, todayIso, validNhsNumber } from './model';
import { GP_PRACTICES, practiceTown } from './gp-practices';
import { Field } from './ui/fields';

const PHONE = /^\+?[\d\s()-]{7,20}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The parts shared by the cadet (TG 21) and staff (TG 22) activity forms. */
export type Common = Pick<FormData, 'activity' | 'contacts' | 'medical' | 'conditions'>;

export const phone = (v: string) => (PHONE.test(v) ? null : 'Enter a valid phone number, like 07624 123456');

export function activityFields(locked: boolean): Field<Common>[] {
  return [
    { path: 'activity.name', label: 'Activity', required: true, maxlength: 60, readonly: locked },
    { path: 'activity.location', label: 'Location', required: true, maxlength: 50, readonly: locked },
    { path: 'activity.dateFrom', label: 'Date from', type: 'date', required: true, width: 'half', readonly: locked },
    {
      path: 'activity.dateTo',
      label: 'Date to',
      type: 'date',
      required: true,
      width: 'half',
      readonly: locked,
      validate: (v, d) => (d.activity.dateFrom && v < d.activity.dateFrom ? 'The end date must be on or after the start date' : null),
    },
  ];
}

export const cadetFields: Field<FormData>[] = [
  {
    path: 'cadet.rank',
    label: 'Rank',
    required: true,
    maxlength: 8,
    width: 'quarter',
    datalist: ['Cdt', 'Cpl', 'Sgt', 'FS', 'CWO'],
  },
  {
    path: 'cadet.surname',
    autocapitalize: 'words',
    label: 'Surname',
    hint: 'Legal name, as on official documents',
    required: true,
    maxlength: 40,
    autocomplete: 'off',
    width: 'half',
  },
  {
    path: 'cadet.forenames',
    autocapitalize: 'words',
    label: 'Forename(s)',
    hint: 'Legal names, as on official documents',
    required: true,
    maxlength: 50,
    autocomplete: 'off',
  },
  {
    path: 'cadet.dob',
    label: 'Date of birth',
    type: 'dateparts',
    required: true,
    width: 'half',
    validate: (v) => {
      const age = ageOn(v, todayIso());
      if (age === null) return 'Enter a valid date of birth';
      if (age < 10 || age > 21) return 'Check the date of birth — cadets are normally aged 12 to 20';
      return null;
    },
  },
  {
    path: 'cadet.gender',
    label: 'Gender',
    required: true,
    maxlength: 12,
    width: 'half',
    datalist: ['Female', 'Male'],
  },
  { path: 'cadet.nationality', label: 'Nationality', required: true, maxlength: 30, width: 'half' },
  { path: 'cadet.religion', label: 'Religion', maxlength: 20, width: 'half' },
  {
    path: 'cadet.religiousNeeds',
    label: 'Special religious needs',
    hint: 'Enter “None” if there are none',
    required: true,
    maxlength: 80,
  },
  {
    path: 'cadet.dietary',
    label: 'Dietary requirements',
    hint: 'Include allergies and intolerances. Enter “None” if there are none',
    required: true,
    maxlength: 120,
  },
  {
    path: 'cadet.dbsNumber',
    label: 'DBS / Disclosure Scotland / AccessNI clearance number',
    hint: 'Needed because the cadet will be 18 or over before the last day of the activity',
    required: true,
    maxlength: 20,
    width: 'half',
    show: (d) => dbsRequired(d.cadet.dob, d.activity.dateTo),
  },
];

export const contactFields: Field<Common>[] = [
  {
    path: 'contacts.nokName',
    autocapitalize: 'words',
    label: 'Next of kin – full name',
    required: true,
    maxlength: 40,
    autocomplete: 'name',
    width: 'half',
  },
  {
    path: 'contacts.nokRelationship',
    label: 'Relationship to cadet',
    required: true,
    maxlength: 30,
    width: 'half',
    datalist: ['Mother', 'Father', 'Guardian', 'Grandparent', 'Carer'],
  },
  {
    path: 'contacts.homeAddress',
    label: 'Home address, including postcode',
    type: 'textarea',
    required: true,
    maxlength: 180,
    rows: 4,
    autocomplete: 'street-address',
  },
  {
    path: 'contacts.homePhone',
    label: 'Home telephone',
    type: 'tel',
    maxlength: 20,
    autocomplete: 'tel',
    width: 'half',
    validate: phone,
  },
  {
    path: 'contacts.mobilePhone',
    label: 'Mobile telephone',
    type: 'tel',
    maxlength: 20,
    autocomplete: 'tel',
    width: 'half',
    validate: phone,
    hint: 'Give at least one phone number',
  },
  {
    path: 'contacts.email',
    label: 'Email',
    type: 'email',
    maxlength: 80,
    autocomplete: 'email',
    validate: (v) => (EMAIL.test(v) ? null : 'Enter an email address in the correct format, like name@example.com'),
  },
  {
    path: 'contacts.altContact',
    label: 'Alternative contact details during the activity',
    hint: 'Only if different from above — for example, if you will be away. Include a name and phone number.',
    type: 'textarea',
    maxlength: 160,
    rows: 3,
  },
];

/** The doctor step. Picking an Isle of Man practice fills in its details (see choosePractice). */
/** `you`: worded for staff filling in their own form. */
export function doctorFields(d: Common, you = false): Field<Common>[] {
  const practice = GP_PRACTICES.find((p) => p.id === d.medical.practice);
  return [
    {
      path: 'medical.practice',
      label: you ? 'Choose your GP practice' : 'Choose the cadet’s GP practice',
      hint: 'This fills in the practice’s details for you. Choose “Other” if it isn’t listed, or to type them in yourself.',
      type: 'select',
      options: [
        ...GP_PRACTICES.map((p) => ({ value: p.id, label: `${p.name} (${practiceTown(p)})`, group: 'Isle of Man GP practices' })),
        { value: 'other', label: 'Other / not on the Isle of Man' },
      ],
    },
    {
      path: 'medical.nhsNumber',
      label: 'NHS number',
      hint: '10 digits, for example 485 777 3456. Leave blank if you do not know it.',
      maxlength: 12,
      inputmode: 'numeric',
      width: 'half',
      validate: (v) => (validNhsNumber(v) ? null : 'Check the NHS number — it should be 10 digits, like 485 777 3456'),
    },
    { path: 'medical.surgery', label: 'Doctor’s surgery / practice', required: true, maxlength: 50 },
    {
      path: 'medical.doctorName',
      label: 'Doctor’s name',
      hint: practice ? 'Start typing, or pick from the practice’s doctors' : undefined,
      maxlength: 40,
      width: 'half',
      datalist: practice?.doctors,
    },
    {
      path: 'medical.doctorPhone',
      label: 'Doctor’s telephone number',
      type: 'tel',
      required: true,
      maxlength: 20,
      width: 'half',
      validate: phone,
    },
    {
      path: 'medical.doctorAddress',
      label: 'Doctor’s address, including postcode',
      type: 'textarea',
      required: true,
      maxlength: 150,
      rows: 3,
    },
  ];
}

export const fsmFields: Field<FormData>[] = [
  {
    path: 'fsm.niNumber',
    label: 'National Insurance number',
    hint: 'Of the parent or guardian claiming, for example QQ 12 34 56 C',
    required: true,
    maxlength: 13,
    width: 'half',
    uppercase: true,
    show: (d) => d.fsm.claim,
    validate: (v) => (NI_PATTERN.test(normaliseNi(v)) ? null : 'Enter a National Insurance number in the correct format, like QQ 12 34 56 C'),
  },
];

export function conditionFields(i: number, d: Common, you = false): Field<Common>[] {
  const c = d.conditions[i];
  const base = `conditions.${i}`;
  const fields: Field<Common>[] = [
    {
      path: `${base}.condition`,
      label: 'Condition',
      hint: 'For example: asthma, nut allergy, ADHD, previous broken wrist',
      required: true,
      maxlength: 100,
    },
  ];
  c.medications.slice(0, MAX_MEDICATIONS).forEach((_, m) => {
    const mp = `${base}.medications.${m}`;
    fields.push(
      { path: `${mp}.name`, label: `Medication ${m + 1} – name`, maxlength: 45, width: 'third' },
      { path: `${mp}.dosage`, label: 'Dosage & frequency', maxlength: 40, width: 'third' },
      { path: `${mp}.storage`, label: 'Storage requirements', maxlength: 35, width: 'third' },
    );
  });
  fields.push(
    {
      path: `${base}.affectedRoutine`,
      label: you ? 'How are you affected during normal routine activities?' : 'How is the cadet affected during normal routine activities?',
      type: 'textarea',
      required: true,
      maxlength: 450,
      rows: 3,
    },
    {
      path: `${base}.affectedStrenuous`,
      label: you ? 'How are you affected during strenuous activities?' : 'How is the cadet affected during strenuous activities?',
      type: 'textarea',
      required: true,
      maxlength: 450,
      rows: 3,
    },
    {
      path: `${base}.soughtAdvice`,
      label: 'Have you sought advice from a healthcare professional about the condition in relation to this activity?',
      type: 'radio',
      required: true,
      options: [
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
      ],
    },
    {
      path: `${base}.adviceDetails`,
      label: 'Details of the advice given',
      type: 'textarea',
      required: true,
      maxlength: 450,
      rows: 3,
      show: (dd) => dd.conditions[i]?.soughtAdvice === 'yes',
    },
    {
      path: `${base}.additionalInfo`,
      label: 'Additional information or comments about managing the condition',
      type: 'textarea',
      maxlength: 450,
      rows: 3,
    },
  );
  return fields;
}

/** Cross-field checks for a condition that per-field validation cannot express. */
export function conditionExtraErrors(i: number, d: Common): Map<string, string> {
  const errors = new Map<string, string>();
  d.conditions[i].medications.forEach((m, j) => {
    if (m.name.trim() && !m.dosage.trim()) errors.set(`conditions.${i}.medications.${j}.dosage`, `Enter the dosage and frequency for ${m.name.trim()}`);
    if (!m.name.trim() && (m.dosage.trim() || m.storage.trim()))
      errors.set(`conditions.${i}.medications.${j}.name`, `Enter the name of medication ${j + 1}`);
  });
  return errors;
}

export function contactExtraErrors(d: Common): Map<string, string> {
  const errors = new Map<string, string>();
  if (!d.contacts.homePhone.trim() && !d.contacts.mobilePhone.trim()) {
    errors.set('contacts.mobilePhone', 'Enter at least one phone number');
  }
  return errors;
}

/**
 * Fill in the practice's name, address and phone when one is picked from the list. Details the
 * parent typed themselves are only replaced when a listed practice is chosen.
 */
export function choosePractice(d: Common): boolean {
  const m = d.medical;
  const p = GP_PRACTICES.find((x) => x.id === m.practice);
  if (p) {
    m.surgery = p.name;
    m.doctorAddress = p.address.join('\n');
    m.doctorPhone = p.phone;
    if (m.doctorName && !p.doctors.includes(m.doctorName)) m.doctorName = '';
    return true;
  }
  // Switching to "Other": clear details that came from the list, keep anything typed.
  const fromList = GP_PRACTICES.find((x) => x.name === m.surgery);
  if (fromList) {
    m.surgery = '';
    m.doctorAddress = '';
    m.doctorPhone = '';
    if (fromList.doctors.includes(m.doctorName)) m.doctorName = '';
    return true;
  }
  return false;
}
