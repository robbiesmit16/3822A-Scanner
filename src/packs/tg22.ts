import { Pack } from '../app/engine';
import { CONFIG } from '../config';
import { ageOn, todayIso, ukDate } from '../model';
import { StaffForm, emptyStaffForm } from '../tg22/model';
import { Field, esc } from '../ui/fields';
import {
  TG23_DECLARATION,
  activityOnChange,
  activitySummary,
  conditionList,
  contactsDoctorSummary,
  contactsStep,
  doctorStep,
  healthActions,
  healthStep,
  healthSummary,
  readActivity,
  startStep,
} from './activity';
import { fetchBytes, row, safeName } from './common';
import { privacyPanel } from './tg21';

/** TG Form 22 (Activity Form – Staff) + one TG Form 23 per condition. Staff fill in and sign their own. */

type Tg22Engine = {
  buildStaffSubmission: typeof import('../pdf/tg22').buildStaffSubmission;
  assets: import('../pdf/tg22').StaffAssets;
};

const staffFields: Field<StaffForm>[] = [
  {
    path: 'staff.rank',
    label: 'Rank',
    required: true,
    maxlength: 10,
    width: 'quarter',
    datalist: ['CI', 'Sgt', 'FS', 'WO', 'Plt Off', 'Fg Off', 'Flt Lt', 'Sqn Ldr', 'Wg Cdr'],
  },
  {
    path: 'staff.surname',
    label: 'Surname',
    hint: 'Legal name, as on official documents',
    required: true,
    maxlength: 40,
    autocomplete: 'family-name',
    autocapitalize: 'words',
    width: 'half',
  },
  {
    path: 'staff.forenames',
    label: 'Forename(s)',
    hint: 'Legal names, as on official documents',
    required: true,
    maxlength: 50,
    autocomplete: 'given-name',
    autocapitalize: 'words',
  },
  {
    path: 'staff.dob',
    label: 'Date of birth',
    type: 'dateparts',
    required: true,
    width: 'half',
    hint: 'For example, 27 3 1985',
    validate: (v) => {
      const age = ageOn(v, todayIso());
      if (age === null) return 'Enter a real date of birth';
      if (age < 18) return 'Staff forms are for adults. Cadets under 18 use the cadet form (TG Form 21)';
      if (age > 100) return 'Check the date of birth';
      return null;
    },
  },
  { path: 'staff.gender', label: 'Gender', required: true, maxlength: 12, width: 'half', datalist: ['Female', 'Male'] },
  { path: 'staff.unit', label: 'ATC / CCF unit', required: true, maxlength: 40, width: 'half' },
  { path: 'staff.wing', label: 'ATC wing / CCF area', required: true, maxlength: 40, width: 'half' },
  { path: 'staff.nationality', label: 'Nationality', required: true, maxlength: 30, width: 'half' },
  { path: 'staff.serviceNumber', label: 'Service number', hint: 'If you have one', maxlength: 15, width: 'half' },
  { path: 'staff.religion', label: 'Religion', maxlength: 20, width: 'half' },
  { path: 'staff.religiousNeeds', label: 'Special religious needs', hint: 'Enter “None” if there are none', required: true, maxlength: 80 },
  {
    path: 'staff.dietary',
    label: 'Dietary requirements',
    hint: 'Include allergies and intolerances. Enter “None” if there are none',
    required: true,
    maxlength: 120,
  },
];

export function tg22Pack(): Pack<StaffForm, Tg22Engine> {
  let locked = false;
  return {
    id: 'tg22',
    name: 'Staff activity form',
    empty: emptyStaffForm,
    init(d, q) {
      locked = readActivity(d, q);
      return locked;
    },
    steps: [
      startStep<StaffForm>(
        `<h1 tabindex="-1">Staff activity form</h1>
        <p class="lead">Use this to complete your <strong>TG Form 22</strong> (Activity Form – Staff) and, if needed,
        a <strong>TG Form 23</strong> (Health Declaration) for each medical condition, for a ${esc(CONFIG.squadronName)} activity.</p>
        <p>This is for adult staff: CFAVs, civilian instructors and staff cadets aged 18 or over. Cadets under 18 use the
        cadet form.</p>
        ${privacyPanel()}
        <p>It takes about 5 minutes. You’ll need your doctor’s details and, if you have any medical conditions, details of
        medication.</p>`,
        () => locked,
      ),
      {
        id: 'staff',
        title: 'Your details',
        fields: () => staffFields,
        render: ({ fields }) => `<h1 tabindex="-1">Your details</h1>${fields(staffFields)}`,
      },
      contactsStep<StaffForm>(),
      doctorStep<StaffForm>(true),
      healthStep<StaffForm>(true),
    ],
    onChange: activityOnChange,
    actions: healthActions,
    signers: (d) => [
      {
        id: 'staff',
        heading: 'Your signature',
        notice: 'Sign the declaration yourself.',
        declaration: `
          <h3>TG Form 22 – Declaration</h3>
          <p>I wish to take part in the activity detailed above.</p>
          <p>I certify that I am fit to participate in supervisory duties and to take part in what may be strenuous pursuits.
          I have declared all medical matters that may affect my participation. I will inform the officer in charge of any
          additional medical matter that may occur after signing this form. The names given above are my legal names.</p>
          ${conditionList(d).length ? TG23_DECLARATION : ''}`,
      },
    ],
    summary(d, change) {
      const s = d.staff;
      return `
        ${activitySummary(d, change, locked)}
        <h2>Your details ${change('staff')}</h2>
        <dl class="summary">
          ${row('Name', `${s.rank} ${s.forenames} ${s.surname.toUpperCase()}`)}
          ${row('Date of birth', ukDate(s.dob))}${row('Gender', s.gender)}${row('Unit', `${s.unit}, ${s.wing}`)}
          ${row('Nationality', s.nationality)}${row('Service number', s.serviceNumber)}
          ${row('Religion', s.religion)}${row('Special religious needs', s.religiousNeeds)}${row('Dietary requirements', s.dietary)}
        </dl>
        ${contactsDoctorSummary(d, change)}
        ${healthSummary(d, change)}`;
    },
    async loadAssets(base) {
      const [mod, fontRegular, fontBold] = await Promise.all([
        import('../pdf/tg22'),
        fetchBytes(`${base}fonts/LiberationSans-Regular.ttf`),
        fetchBytes(`${base}fonts/LiberationSans-Bold.ttf`),
      ]);
      return { buildStaffSubmission: mod.buildStaffSubmission, assets: { fontRegular, fontBold } };
    },
    build: (d, sigs, a) => a.buildStaffSubmission({ ...d, conditions: conditionList(d), signature: sigs.staff ?? null }, a.assets),
    filename: (d) =>
      `${['TG22', safeName(d.staff.surname.toUpperCase()), safeName(d.activity.name), d.activity.dateFrom].filter(Boolean).join('_')}.pdf`,
    subject: (d) => `${conditionList(d).length ? 'TG Form 22 & 23' : 'TG Form 22'} – ${d.staff.rank} ${d.staff.surname.toUpperCase()} – ${d.activity.name}`,
    describe: (d) => (conditionList(d).length ? `TG Form 22 and ${conditionList(d).length} × TG Form 23` : 'TG Form 22'),
    mailBody: (d) =>
      [
        'Hello,',
        '',
        `Please find attached my completed ${
          conditionList(d).length ? `TG Form 22 and ${conditionList(d).length} TG Form 23(s)` : 'TG Form 22'
        } for ${d.activity.name} (${ukDate(d.activity.dateFrom)} – ${ukDate(d.activity.dateTo)}).`,
        '',
        'Thank you',
        `${d.staff.rank} ${d.staff.forenames} ${d.staff.surname}`.trim(),
      ].join('\n'),
    hasData: (d) => Boolean(d.staff.surname || d.contacts.nokName),
  };
}
