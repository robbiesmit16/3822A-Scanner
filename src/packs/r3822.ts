import { Pack, SignerSpec, StepDef } from '../app/engine';
import { CONFIG } from '../config';
import { ageOn, todayIso, ukDate } from '../model';
import type { Widget } from '../pdf/template';
import {
  ALLERGIES,
  CONSENTS,
  ConsentKey,
  DIETS,
  ETHNICITIES,
  GENDERS,
  H_CONDITIONS,
  PRONOUNS,
  R3822Data,
  YOUTH_ORGS,
  addressOf,
  cadetSigns3822H,
  emptyHealthCondition,
  emptyR3822,
  healthFormCount,
  includesHealth,
  SCHOOLS,
  schoolName,
} from '../r3822/model';
import { EMAIL, phone } from '../steps';
import { Field, esc } from '../ui/fields';
import { fetchBytes, fetchJson, row, safeName } from './common';
import { privacyPanel } from './tg21';

type D = R3822Data;
type F = Field<D>;

type R3822Engine = {
  build3822: typeof import('../pdf/r3822').build3822;
  assets: import('../pdf/r3822').R3822Assets;
};

const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];
const SEVERITY = [
  { value: 'mild', label: 'Mild' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'severe', label: 'Severe' },
];
const MAX_HEALTH_CONDITIONS = 10;

const email = (v: string) => (EMAIL.test(v) ? null : 'Enter an email address in the correct format, like name@example.com');
const postcode = (v: string, d: D) =>
  /united kingdom|^uk$|isle of man|^gb/i.test(d.cadet.address.country) && !/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i.test(v.trim())
    ? 'Enter a real postcode, like IM1 1AA'
    : null;
const joining = (d: D) => d.mode === 'joining';

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

function addressFields(prefix: string, show?: (d: D) => boolean, who = ''): F[] {
  const p = `${prefix}.address`;
  return [
    { path: `${p}.property`, label: `${who}Property name or number`, required: true, maxlength: 40, width: 'half', show, autocapitalize: 'words' },
    { path: `${p}.street`, label: 'Street', autocapitalize: 'words', required: true, maxlength: 50, width: 'half', show, autocomplete: 'address-line1' },
    { path: `${p}.area`, label: 'Area', autocapitalize: 'words', maxlength: 40, width: 'half', show, autocomplete: 'address-line2' },
    { path: `${p}.town`, label: 'Town', autocapitalize: 'words', required: true, maxlength: 40, width: 'half', show, autocomplete: 'address-level2' },
    { path: `${p}.county`, label: 'County', maxlength: 40, width: 'half', show },
    { path: `${p}.postcode`, label: 'Postcode', required: true, maxlength: 10, width: 'quarter', uppercase: true, show, autocomplete: 'postal-code', validate: postcode },
    { path: `${p}.country`, label: 'Country', required: true, maxlength: 30, width: 'quarter', show },
  ];
}

function phoneEmailFields(prefix: string, show?: (d: D) => boolean, emailRequired = true): F[] {
  // Let the phone fill in the parent's own number and email; the cadet's and others' are typed.
  const own = prefix === 'nok';
  return [
    { path: `${prefix}.mobile`, label: 'Mobile phone', type: 'tel', maxlength: 20, width: 'half', validate: phone, show, hint: 'Give at least one phone number', autocomplete: own ? 'tel' : 'off' },
    { path: `${prefix}.home`, label: 'Home phone', type: 'tel', maxlength: 20, width: 'half', validate: phone, show },
    { path: `${prefix}.email1`, label: 'Primary email', type: 'email', required: emailRequired, maxlength: 80, width: 'half', validate: email, show, autocomplete: own ? 'email' : 'off' },
    { path: `${prefix}.email2`, label: 'Secondary email', type: 'email', maxlength: 80, width: 'half', validate: email, show },
  ];
}

const cadetNameFields: F[] = [
  { path: 'cadet.fullName', label: 'Cadet’s full legal name', required: true, maxlength: 60, autocomplete: 'off', autocapitalize: 'words' },
  {
    path: 'cadet.dob',
    label: 'Date of birth',
    type: 'dateparts',
    required: true,
    width: 'half',
    validate: (v) => {
      const age = ageOn(v, todayIso());
      if (age === null) return 'Enter a real date of birth';
      if (age < 11 || age > 20) return 'Check the date of birth: cadets are usually aged 12 to 18';
      return null;
    },
  },
];

const cadetDetailFields: F[] = [
  { path: 'cadet.religion', label: 'Religion', maxlength: 30, width: 'half', hint: 'Leave blank or write “None” if not applicable' },
  { path: 'cadet.nationality', label: 'Nationality', required: true, maxlength: 30, width: 'half' },
  { path: 'cadet.gender', label: 'Gender', type: 'radio', required: true, options: GENDERS },
  { path: 'cadet.genderOther', label: 'Please specify', required: true, maxlength: 30, show: (d) => d.cadet.gender === 'other' },
  { path: 'cadet.pronoun', label: 'Pronoun', type: 'radio', options: PRONOUNS },
  {
    path: 'cadet.ethnicity',
    label: 'Ethnicity',
    type: 'select',
    required: true,
    options: ETHNICITIES.map((e) => ({ value: e.value, label: e.label, group: e.group === e.label ? undefined : e.group })),
  },
];

const backgroundFields: F[] = [
  {
    path: 'cadet.externalAgency',
    label:
      'Is there a Local Authority representative working with your family including Social Worker, Early Help Worker, Family Support Worker or Family Intervention Worker?',
    type: 'radio',
    required: true,
    options: YES_NO,
  },
  ...YOUTH_ORGS.map((o): F => ({ path: `cadet.youth.${o.key}`, label: o.label, type: 'checkbox' })),
  { path: 'cadet.otherOrg', label: 'Any other youth organisation', maxlength: 60 },
];

const cadetContactFields: F[] = [...addressFields('cadet'), ...phoneEmailFields('cadet')];

const nokSeparate = (d: D) => !d.nok.sameAddress;
const nokFields: F[] = [
  {
    path: 'nok.hasPR',
    label: 'Do you have parental responsibility for the cadet?',
    type: 'radio',
    required: true,
    options: YES_NO,
    validate: (v) => (v === 'no' ? 'The consent certificate must be completed and signed by someone with parental responsibility' : null),
  },
  { path: 'nok.title', label: 'Title', maxlength: 10, width: 'quarter', datalist: ['Mr', 'Mrs', 'Miss', 'Ms', 'Mx', 'Dr'] },
  { path: 'nok.fullName', label: 'Full name', required: true, maxlength: 50, width: 'half', autocomplete: 'name', autocapitalize: 'words' },
  { path: 'nok.relationship', label: 'Relationship to cadet', required: true, maxlength: 30, width: 'quarter', datalist: ['Mother', 'Father', 'Guardian', 'Grandparent', 'Carer'] },
  { path: 'nok.sameAddress', label: 'Same address as the cadet', type: 'checkbox' },
  ...addressFields('nok', nokSeparate),
  ...phoneEmailFields('nok', undefined, false),
];

const extraOn = (d: D) => d.extra.include === 'yes';
const extraSeparate = (d: D) => extraOn(d) && !d.extra.sameAddress;
const extraFields: F[] = [
  { path: 'extra.include', label: 'Do you want to give an additional contact?', type: 'radio', required: true, options: YES_NO },
  { path: 'extra.title', label: 'Title', maxlength: 10, width: 'quarter', show: extraOn, datalist: ['Mr', 'Mrs', 'Miss', 'Ms', 'Mx', 'Dr'] },
  { path: 'extra.fullName', label: 'Full name', required: true, maxlength: 50, width: 'half', show: extraOn, autocapitalize: 'words' },
  { path: 'extra.relationship', label: 'Relationship to cadet', required: true, maxlength: 30, width: 'quarter', show: extraOn },
  { path: 'extra.sameAddress', label: 'Same address as the cadet', type: 'checkbox', show: extraOn },
  ...addressFields('extra', extraSeparate),
  ...phoneEmailFields('extra', extraOn, false),
];

const consent = (key: ConsentKey, label = CONSENTS[key].label): F => ({
  path: `consents.${key}`,
  label,
  type: 'radio',
  required: true,
  options: YES_NO,
});

const medicalFields: F[] = [
  {
    path: 'hasMedical',
    label: 'Does your child have any specific medical conditions, Special Educational Needs, allergies, or special dietary requirements?',
    hint: 'If yes, you will fill in the RAFAC Form 3822H Health Declaration in the next steps.',
    type: 'radio',
    required: true,
    options: YES_NO,
  },
  consent('medicalTreatment'),
];

const additionalFields: F[] = [
  { path: 'additional.schoolChoice', label: 'School', type: 'radio', options: SCHOOLS },
  {
    path: 'additional.school',
    label: 'Name of school',
    required: true,
    maxlength: 60,
    autocapitalize: 'words',
    show: (d) => d.additional.schoolChoice === 'other',
  },
  { path: 'additional.heard', label: 'Where did you hear about the unit?', maxlength: 80 },
  { path: 'additional.reason', label: 'Reason for joining', type: 'textarea', maxlength: 200, rows: 3 },
  consent('contactShare'),
];

const ehcFields: F[] = [
  { path: 'health.ehc', label: 'Does your child have an Education, Health and Care Plan?', type: 'radio', required: true, options: YES_NO },
  {
    path: 'health.ehcCopy',
    label: 'Are you willing to provide a copy of the Education, Health and Care Plan?',
    hint: 'Sharing it will help the squadron understand your child’s needs and make sure the right support is provided. Don’t attach it here — give it to the squadron separately.',
    type: 'radio',
    required: true,
    options: YES_NO,
    show: (d) => d.health.ehc === 'yes',
  },
];

function conditionDetailFields(i: number): F[] {
  const p = `health.details.${i}`;
  return [
    {
      path: `${p}.name`,
      label: 'Name of condition',
      required: true,
      maxlength: 60,
      datalist: H_CONDITIONS.filter((c) => c.key !== 'other').map((c) => c.label),
    },
    { path: `${p}.severity`, label: 'Severity', type: 'radio', required: true, options: SEVERITY },
    { path: `${p}.soughtAdvice`, label: 'Have you sought advice from a healthcare professional about your child’s condition?', type: 'radio', required: true, options: YES_NO },
    { path: `${p}.routine`, label: 'How is your child affected by the condition during normal routine activities?', type: 'textarea', required: true, maxlength: 200, rows: 3 },
    { path: `${p}.strenuous`, label: 'How is your child affected by the condition during strenuous activities?', type: 'textarea', required: true, maxlength: 200, rows: 3 },
    {
      path: `${p}.control`,
      label: 'Is your child able to control their condition without the need for further intervention?',
      hint: 'Explain briefly',
      type: 'textarea',
      required: true,
      maxlength: 200,
      rows: 3,
    },
    { path: `${p}.medName`, label: 'Name of medication', hint: 'Leave blank if none', maxlength: 60 },
    { path: `${p}.medDosage`, label: 'Dosage / frequency', maxlength: 60, width: 'half' },
    { path: `${p}.medStorage`, label: 'Storage requirements', maxlength: 60, width: 'half' },
  ];
}

function allergyFields(): F[] {
  return ALLERGIES.flatMap((a): F[] => {
    const on = (x: D) => x.health.allergies[a.key].has;
    return [
      { path: `health.allergies.${a.key}.has`, label: a.label, type: 'checkbox' },
      {
        path: `health.allergies.${a.key}.auto`,
        label: `${a.label}: is an auto-injector (e.g. EpiPen) used to treat a severe reaction?`,
        type: 'radio',
        required: true,
        options: YES_NO,
        show: on,
      },
      { path: `health.allergies.${a.key}.severity`, label: `${a.label}: severity`, type: 'radio', required: true, options: SEVERITY, show: on },
      ...(a.key === 'other'
        ? [{ path: 'health.allergyOther', label: 'Details of the other allergy', type: 'textarea', required: true, maxlength: 150, rows: 2, show: on } as F]
        : []),
    ];
  });
}

const dietFields: F[] = [
  ...DIETS.map((x): F => ({ path: `health.diet.${x.key}`, label: x.label, type: 'checkbox' })),
  { path: 'health.dietOther', label: 'Details of the other dietary restriction', type: 'textarea', required: true, maxlength: 150, rows: 2, show: (d) => d.health.diet.other },
];

// ---------------------------------------------------------------------------
// Declarations (wording from the forms)
// ---------------------------------------------------------------------------

const DECL_3822A = `
  <h3>RAFAC Form 3822A – Section 2a</h3>
  <p>I give my consent as the person with parental responsibility for the child named in Section 1 to join the RAF Air Cadets and
  participate in the events and activities, I have expressly given consent to in this Consent Certificate.</p>
  <p>By signing this form, you give consent to the child’s personal data being processed by the RAF Air Cadets.</p>
  <h3>RAFAC Form 3822A – Section 3</h3>
  <p>By signing this Consent Certificate, I consent to my child named in Section 1 to join the RAF Air Cadets. I confirm that they are
  at least 12 years of age and not below Year 8 at school (or at least 12 years old and in secondary education in Scotland).</p>
  <p>Furthermore, I understand that I am responsible for any clothing and equipment loaned to them, which remains the property of Her
  Majesty’s Government, and I will ensure that it is returned in good condition (fair wear and tear excepted) immediately when they
  cease to be an RAF Air Cadet or whenever called upon to do so by a duly authorised officer.</p>
  <p>I understand that I can withdraw my consent, in writing, at any time.</p>
  <h3>RAFAC Form 3822A – Section 8 – Parent/Guardian Agreement</h3>
  <p>I understand that the data from this form (and any 3822H RAF Air Cadets Health Declaration Form(s)) will be transferred to the
  Cadet Forces MIS and will be used to create my child’s central record.</p>
  <p>I also understand that the consent I have granted on this certificate will be similarly transferred to the computer system.</p>
  <p>I understand that this form will be scanned and uploaded to my child’s central record and my ongoing consent will be held
  digitally on Cadet Forces MIS.</p>
  <p>My signature on this form confirms the consent that I have granted on behalf of the child named in section 1. I understand that
  my consent may be withdrawn by writing to the unit’s Officer Commanding.</p>`;

const DECL_3822H = `
  <h3>RAFAC Form 3822H – Section 5 – Declaration</h3>
  <p>I fully understand that RAF Air Cadets events and activities may be strenuous and conducted in environmental conditions such as
  dust, fumes, extremes of temperature and altitudes that may aggravate my child’s condition(s). I confirm that I have consulted a
  healthcare professional if there is any doubt regarding my child’s suitability for the event or activity or my child’s fitness /
  ability to take part. Should there be any change in my child’s condition(s) after signing this declaration, I will inform the
  officer in charge of the event or activity prior to travelling to the activity.</p>`;

const DATA_PROTECTION = `
  <details class="form-text"><summary>Section 7 – Data protection (read the form’s wording)</summary>
  <p>This information will be held and processed for the purposes set out in the RAF Air Cadets Privacy Notice - Cadets.</p>
  <p>The RAF Air Cadets utilises official MOD web-based accredited collaboration, meeting and training tools to deliver
  web-based/virtual training sessions and meetings for official cadet events. Such sessions will always have a minimum of two Cadet
  Forces Adult Volunteers present and all sessions may be recorded. The recordings are held on the Cadet Forces infrastructure for
  safeguarding purposes and only the local unit and MOD Permanent Staff have access to the recordings. Should parents/guardians not
  give consent for their child to take part in such sessions, cadets will not be permitted to take part.</p>
  <p>I understand that I have the right, as the adult with parental responsibility, to access data relating to my child, to be
  informed about the existence and extent of data processing, to rectify incorrect personal data and to oppose further processing on
  serious and legitimate grounds. The personal details contained in this Consent Certificate will be transferred to my child’s central
  record held on the Cadet Forces MIS.</p>
  <p>Consent for web-based/virtual training delivery and meetings may be withdrawn at any time by speaking to the local unit
  commander. To exercise these rights, please contact the local unit commander in the first instance or the RAF Air Cadets Data
  Protection Officer on RAFAC-HQ-DPA@mod.gov.uk.</p>
  </details>`;

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

const health = (d: D) => includesHealth(d);
const anyCondition = (d: D) => Object.values(d.health.conditions).some(Boolean);

function steps(): StepDef<D>[] {
  return [
    {
      id: 'start',
      title: 'Start',
      next: 'Start',
      render: ({ data: d }) =>
        d.mode === 'joining'
          ? `<h1 tabindex="-1">Joining the RAF Air Cadets</h1>
            <p class="lead">Use this to complete the <strong>RAFAC Form 3822A</strong> (Consent Certificate) for a new cadet joining
            ${esc(CONFIG.squadronName)} and, if the cadet has any medical conditions, special educational needs, allergies or dietary
            requirements, the <strong>RAFAC Form 3822H</strong> (Health Declaration).</p>
            ${privacyPanel()}
            <p>It takes about 15 minutes. It must be completed by a parent or guardian with <strong>parental responsibility</strong>.
            If the cadet is 16 or over and has a health declaration, they will also need to sign it, so have them with you at the end.</p>`
          : `<h1 tabindex="-1">Update a cadet’s health declaration</h1>
            <p class="lead">Use this to complete a <strong>RAFAC Form 3822H</strong> (Health Declaration) for a cadet at
            ${esc(CONFIG.squadronName)}: for example, if a medical condition, allergy or dietary need has started or changed.</p>
            ${privacyPanel()}
            <p>Cadets aged 16 or over sign this themselves. For younger cadets, a parent or guardian signs.</p>`,
    },
    {
      id: 'cadet',
      title: 'Cadet details',
      fields: (d) => (joining(d) ? [...cadetNameFields, ...cadetDetailFields] : cadetNameFields),
      render: ({ data: d, fields }) =>
        joining(d)
          ? `<h1 tabindex="-1">Cadet details</h1>
            <p class="hint">Gender and ethnicity information is collated for the purpose of statistical reporting to the Ministry of
            Defence, but all personal identifiers are removed from this data before reporting takes place. Completion of this section is
            taken as your consent to this additional use of this personal data.</p>
            ${fields([...cadetNameFields, ...cadetDetailFields])}`
          : `<h1 tabindex="-1">Cadet details</h1>${fields(cadetNameFields)}`,
    },
    {
      id: 'background',
      title: 'Background',
      show: joining,
      fields: () => backgroundFields,
      render: ({ fields }) => `
        <h1 tabindex="-1">External agencies &amp; youth organisations</h1>
        ${fields(backgroundFields.slice(0, 1))}
        <fieldset class="field"><legend>Has your child ever been a member of any of these youth organisations?</legend>
        <p class="hint">Tick all that apply.</p>
        ${fields(backgroundFields.slice(1, -1))}</fieldset>
        ${fields(backgroundFields.slice(-1))}`,
    },
    {
      id: 'contact',
      title: 'Cadet contact details',
      show: joining,
      fields: () => cadetContactFields,
      validate: (d) => onePhone(d, 'cadet'),
      render: ({ fields }) => `
        <h1 tabindex="-1">Cadet’s address &amp; contact details</h1>
        <p class="hint">At least one phone number and an email address are required. They are used to set up your child’s central
        record and Cadet Portal account. The primary email is used for Cadet Portal, including event notifications and password
        resets: ideally one your child can access, but it can be your own.</p>
        ${fields(cadetContactFields)}`,
    },
    {
      id: 'nok',
      title: 'Next of kin',
      show: joining,
      fields: () => nokFields,
      validate: (d) => onePhone(d, 'nok'),
      render: ({ fields }) => `
        <h1 tabindex="-1">Next of kin</h1>
        <p class="hint">This is you, the parent or guardian completing this form. Your details will also be added to the Cadet Forces
        MIS; to update them later, speak to the squadron staff.</p>
        ${fields(nokFields)}`,
    },
    {
      id: 'extra',
      title: 'Additional contact',
      show: joining,
      fields: () => extraFields,
      validate: (d) => (extraOn(d) ? onePhone(d, 'extra') : new Map()),
      render: ({ fields }) => `
        <h1 tabindex="-1">Additional contact <span class="optional">(optional)</span></h1>
        <p class="hint">For example, another parent or a grandparent.</p>
        ${fields(extraFields)}`,
    },
    {
      id: 'consents',
      title: 'Consent to participate',
      show: joining,
      fields: () => (['photo', 'fly1', 'fly2', 'fly3', 'fly4', 'lfmt', 'phys', 'lowerRisk', 'medInform', 'transport'] as ConsentKey[]).map((k) => consent(k)),
      render: ({ fields }) => `
        <h1 tabindex="-1">Consent to participate</h1>
        <p>Answer each question. These are the questions in Section 3 of the 3822A; open “Read the form’s wording” for the full
        explanation printed on the form.</p>
        <div class="consent-group"><h2>Photographs and videos</h2>
          <details class="form-text"><summary>Read the form’s wording</summary>
          <p>The RAF Air Cadets frequently takes photographs/videos of cadets participating in cadet related events and activities.
          These images may appear in press publications, promotional videos, website articles, including on the RAF Air Cadets websites
          and social media and occasionally on television, to promote and aid recruitment in the RAF Air Cadets. The RAF Air Cadets never
          release home addresses to the media. All taken and stored images are within the limitations of the Data Protection Act 2018 and
          UK General Data Protection Regulations (GDPR). Some web-based/virtual training sessions and meetings will be recorded which may
          be broadcast through web streaming and videos on official RAF Air Cadets channels and mechanisms.</p></details>
          ${fields([consent('photo')])}</div>
        <div class="consent-group"><h2>Flying</h2>
          <details class="form-text"><summary>Read the form’s wording</summary>
          <p>As an RAF Air Cadet, your child may have the opportunity of passenger or instructional flights in British military
          registered aircraft. All military aviation activity is conducted under MAA regulation. Whilst the activity is not directly
          delivered by the RAF Air Cadets, should such opportunities present themselves, your child will only be permitted in the aircraft
          if your consent has been given.</p>
          <p>Irrespective of aircraft type, your child will have been thoroughly briefed and appropriately supplied with safety equipment
          before flight. Medical fitness of cadets is important for the safety of the aircraft and crew. Cadets may be required to undertake
          further medical scrutiny before being allowed to fly in certain military aircraft types. If, because of further medical scrutiny,
          Cadets are found to be medically unsuitable, they will be prevented from undertaking flights.</p>
          <p>Whilst the MOD does all it can to reduce the risks associated with flying and the RAF Air Cadets will carefully supervise your
          child and ensure their safety at all times, flying activity will always involve an element of risk and whilst accidents are rare,
          they can happen and can be fatal.</p></details>
          <p>I consent to my child flying in the following categories of aircraft:</p>
          ${fields((['fly1', 'fly2', 'fly3', 'fly4'] as ConsentKey[]).map((k) => consent(k)))}</div>
        <div class="consent-group"><h2>Shooting</h2>
          <details class="form-text"><summary>Read the form’s wording</summary>
          <p>As an RAF Air Cadet, your child may have the opportunity to fire Air Rifles, Small-Bore Rifles, Full-Bore Rifles and Shotguns
          as part of our Progressive Training Syllabus on authorised Live Firing Marksmanship Training events. All Live Firing
          Marksmanship Training is conducted under the Cadet Safe System of Training.</p>
          <p>Irrespective of the type of Cadet Weapon System used, your child will have been thoroughly trained through a course of Initial
          Weapons Training by qualified instructors and will have passed a mandatory Weapon Handling Test before they are permitted to fire
          any Cadet Weapon System. Cadets are required to re-take Weapon Handling Tests regularly.</p>
          <p>The MOD does all it can to reduce the risk of Live Firing Marksmanship Training to be as low as reasonably practicable and the
          RAF Air Cadets will carefully supervise your child and ensure their safety at all times. Live Firing Marksmanship Training will
          always involve an element of risk and whilst accidents are rare, they can happen and can be fatal.</p></details>
          ${fields([consent('lfmt')])}</div>
        <div class="consent-group"><h2>Physical and lower-risk activities</h2>
          <details class="form-text"><summary>Read the form’s wording</summary>
          <p>As part of the normal RAF Air Cadets programme, cadets may participate in strenuous physical activities such as fieldcraft,
          adventure training and leadership exercises, under controlled conditions, led by appropriately trained, current, competent, and
          qualified staff.</p>
          <p>Lower risk activities might include (but are not limited to): minor public military events where cadets wear uniform in public
          such as fundraising (e.g. supermarket bag packs), local recruitment events such as local fairs and church services; other local
          unit or multi-unit events away from the unit headquarters risk assessed as lower risk; the transport elements of attendance at
          Air Experience Flights and Volunteer Gliding Squadrons; and virtual/web-based meetings and training through accredited MOD
          online platforms.</p>
          <p>Higher risk events (e.g. adventure training and Duke of Edinburgh’s Award expeditions, fieldcraft, large public military
          events, overnight stays) need your express consent each time, using a separate consent form and health declaration.</p>
          <p>Note: if you are not prepared to grant consent for lower risk events, the unit will issue you with a Cadet Activities Consent
          Form and Health Declaration for each individual event or activity away from the unit headquarters.</p></details>
          ${fields([consent('phys', 'I consent to my child participating in strenuous physical activities'), consent('lowerRisk'), consent('medInform')])}</div>
        <div class="consent-group"><h2>Transport</h2>
          <details class="form-text"><summary>Read the form’s wording</summary>
          <p>Details of transport arrangements will be included in local event/activity joining instructions issued to cadets through
          Cadet Portal and through verbal briefings to the cadets. Should parents/guardians have any questions about transport arrangements
          for specific events or activities, they should contact the unit Officer Commanding or event organiser in the first instance.</p>
          </details>
          ${fields([consent('transport')])}</div>`,
    },
    {
      id: 'medical',
      title: 'Medical',
      show: joining,
      fields: () => medicalFields,
      render: ({ fields }) => `
        <h1 tabindex="-1">Medical information &amp; treatment</h1>
        ${fields(medicalFields.slice(0, 1))}
        <h2>Consent to medical treatment</h2>
        <p>Should your child suffer a medical emergency during an event or activity, it may be necessary to evacuate them to the
        nearest suitable medical facility for treatment.</p>
        ${fields(medicalFields.slice(1))}`,
    },
    {
      id: 'conditions',
      title: 'Medical conditions',
      show: health,
      fields: (d) => [...H_CONDITIONS.map((c): F => ({ path: `health.conditions.${c.key}`, label: c.label, type: 'checkbox' })), ...ehcFields, ...d.health.details.flatMap((_, i) => conditionDetailFields(i))],
      validate: (d) => {
        const errs = new Map<string, string>();
        if (anyCondition(d) && !d.health.details.length) errs.set('health.details', 'Add details of at least one condition');
        return errs;
      },
      render: ({ data: d, fields, errors }) => {
        const listErr = errors.get('health.details');
        const blocks = d.health.details
          .map(
            (c, i) => `
            <section class="condition" aria-labelledby="hc-${i}">
              <h2 id="hc-${i}">Condition ${i + 1}${c.name ? `: ${esc(c.name)}` : ''}</h2>
              ${fields(conditionDetailFields(i))}
              <div class="condition-actions">
                <button type="button" class="button button-warning" data-action="pack:remove-health" data-index="${i}">Remove this condition</button>
              </div>
            </section>`,
          )
          .join('');
        return `
          <h1 tabindex="-1">Medical conditions</h1>
          <p class="hint">This is the RAFAC Form 3822H Health Declaration. Some severe conditions may prevent your child taking part in
          some activities; the Officer Commanding may want to speak to you about anything declared here. The aim is to make sure your
          child can safely take part in as many activities as possible.</p>
          <fieldset class="field"><legend>Please declare any medical conditions which may have a substantial and/or long-term effect on
          your child’s ability to carry out normal day-to-day activities</legend>
          <p class="hint">Tick all that apply. Leave all unticked if none.</p>
          ${fields(H_CONDITIONS.map((c): F => ({ path: `health.conditions.${c.key}`, label: c.label, type: 'checkbox' })))}
          </fieldset>
          ${fields(ehcFields)}
          <h2>Details of each condition</h2>
          <p>Tell us how each condition affects your child. Each 3822H has room for two conditions, so more than two will be put on
          extra copies of the form automatically.</p>
          <div class="field${listErr ? ' field-error' : ''}" id="f-health-details">
            ${listErr ? `<p class="error-message"><span class="visually-hidden">Error:</span> ${esc(listErr)}</p>` : ''}
          </div>
          ${blocks}
          ${
            d.health.details.length < MAX_HEALTH_CONDITIONS
              ? `<button type="button" class="button button-secondary" data-action="pack:add-health">${d.health.details.length ? 'Add another condition' : 'Add a condition'}</button>`
              : ''
          }`;
      },
    },
    {
      id: 'allergies',
      title: 'Allergies & diet',
      show: health,
      fields: () => [...allergyFields(), ...dietFields],
      render: ({ fields }) => `
        <h1 tabindex="-1">Allergies &amp; dietary restrictions</h1>
        <fieldset class="field"><legend>Does your child have any of these allergies?</legend>
        <p class="hint">Tick all that apply. For each, say whether an auto-injector is used and how severe it is.</p>
        ${fields(allergyFields())}
        </fieldset>
        <fieldset class="field"><legend>Does your child have any dietary restrictions?</legend>
        <p class="hint">Tick all that apply.</p>
        ${fields(dietFields)}
        </fieldset>`,
    },
    {
      id: 'additional',
      title: 'Additional information',
      show: joining,
      fields: () => additionalFields,
      render: ({ fields }) => `
        <h1 tabindex="-1">Additional information</h1>
        ${fields(additionalFields.slice(0, 4))}
        <h2>Communication preferences</h2>
        <p>Your email address and telephone number will be used by RAF Air Cadets permanent staff and Cadet Forces Adult Volunteers
        as the primary method to communicate with you about your child.</p>
        ${fields(additionalFields.slice(4))}
        ${DATA_PROTECTION}`,
    },
  ];
}

function onePhone(d: D, who: 'cadet' | 'nok' | 'extra'): Map<string, string> {
  const c = d[who];
  return !c.mobile.trim() && !c.home.trim() ? new Map([[`${who}.mobile`, 'Enter at least one phone number']]) : new Map();
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

const yn = (v: string) => (v === 'yes' ? 'Yes' : v === 'no' ? 'No' : '');
const label = (list: { value: string; label: string }[], v: string) => list.find((o) => o.value === v)?.label ?? '';
const addr = (a: R3822Data['cadet']['address']) => [a.property, a.street, a.area, a.town, a.county, a.postcode.toUpperCase(), a.country].filter((x) => x.trim()).join(', ');

function summary(d: D, change: (id: string) => string): string {
  const c = d.cadet;
  const out: string[] = [];
  out.push(`<h2>Cadet ${change('cadet')}</h2><dl class="summary">${row('Name', c.fullName)}${row('Date of birth', ukDate(c.dob))}`);
  if (joining(d)) {
    out.push(
      `${row('Religion', c.religion)}${row('Nationality', c.nationality)}
      ${row('Gender', c.gender === 'other' ? c.genderOther : label(GENDERS, c.gender))}${row('Pronoun', label(PRONOUNS, c.pronoun))}
      ${row('Ethnicity', label(ETHNICITIES, c.ethnicity))}</dl>
      <h2>Background ${change('background')}</h2><dl class="summary">
      ${row('Local Authority involvement', yn(c.externalAgency))}
      ${row('Previous youth organisations', [...YOUTH_ORGS.filter((o) => c.youth[o.key]).map((o) => o.label), c.otherOrg].filter(Boolean).join('\n') || 'None')}</dl>
      <h2>Cadet contact details ${change('contact')}</h2><dl class="summary">
      ${row('Address', addr(c.address))}${row('Mobile', c.mobile)}${row('Home phone', c.home)}${row('Primary email', c.email1)}${row('Secondary email', c.email2)}</dl>`,
    );
    for (const who of ['nok', 'extra'] as const) {
      const k = d[who];
      if (who === 'extra' && d.extra.include !== 'yes') {
        out.push(`<h2>Additional contact ${change('extra')}</h2><dl class="summary">${row('Additional contact', 'None')}</dl>`);
        continue;
      }
      out.push(`<h2>${who === 'nok' ? 'Next of kin' : 'Additional contact'} ${change(who)}</h2><dl class="summary">
        ${who === 'nok' ? row('Parental responsibility', yn(d.nok.hasPR)) : ''}
        ${row('Name', `${k.title} ${k.fullName}`.trim())}${row('Relationship', k.relationship)}
        ${row('Address', k.sameAddress ? 'Same as cadet' : addr(addressOf(d, who)))}
        ${row('Mobile', k.mobile)}${row('Home phone', k.home)}${row('Primary email', k.email1)}${row('Secondary email', k.email2)}</dl>`);
    }
    const consents = (Object.keys(CONSENTS) as ConsentKey[]).filter((k) => k !== 'medicalTreatment' && k !== 'contactShare');
    out.push(`<h2>Consents ${change('consents')}</h2><dl class="summary">${consents.map((k) => row(CONSENTS[k].label, yn(d.consents[k]))).join('')}</dl>
      <h2>Medical ${change('medical')}</h2><dl class="summary">
      ${row('Medical conditions, SEN, allergies or dietary needs', yn(d.hasMedical))}${row(CONSENTS.medicalTreatment.label, yn(d.consents.medicalTreatment))}</dl>`);
  } else {
    out.push('</dl>');
  }
  if (includesHealth(d)) {
    const h = d.health;
    const ticked = H_CONDITIONS.filter((x) => h.conditions[x.key]).map((x) => x.label);
    out.push(`<h2>Medical conditions (3822H) ${change('conditions')}</h2><dl class="summary">
      ${row('Conditions', ticked.join(', ') || 'None')}
      ${row('Education, Health and Care Plan', yn(h.ehc) + (h.ehc === 'yes' ? ` (willing to provide a copy: ${yn(h.ehcCopy)})` : ''))}</dl>`);
    h.details.forEach((x, i) =>
      out.push(`<h3>Condition ${i + 1}: ${esc(x.name)} ${change('conditions')}</h3><dl class="summary">
        ${row('Severity', label(SEVERITY, x.severity))}${row('Healthcare advice sought', yn(x.soughtAdvice))}
        ${row('Routine activities', x.routine)}${row('Strenuous activities', x.strenuous)}${row('Control without intervention', x.control)}
        ${row('Medication', x.medName ? `${x.medName}${x.medDosage ? ` – ${x.medDosage}` : ''}${x.medStorage ? ` (${x.medStorage})` : ''}` : 'None')}</dl>`),
    );
    const allergies = ALLERGIES.filter((a) => h.allergies[a.key].has).map((a) => {
      const v = h.allergies[a.key];
      return `${a.key === 'other' ? `Other: ${h.allergyOther}` : a.label} – ${label(SEVERITY, v.severity)}${v.auto === 'yes' ? ', auto-injector' : ''}`;
    });
    const diets = DIETS.filter((x) => h.diet[x.key]).map((x) => (x.key === 'other' ? `Other: ${h.dietOther}` : x.label));
    out.push(`<h2>Allergies &amp; diet ${change('allergies')}</h2><dl class="summary">
      ${row('Allergies', allergies.join('\n') || 'None')}${row('Dietary restrictions', diets.join('\n') || 'None')}</dl>`);
  }
  if (joining(d)) {
    out.push(`<h2>Additional information ${change('additional')}</h2><dl class="summary">
      ${row('School', schoolName(d))}${row('Where you heard about the unit', d.additional.heard)}${row('Reason for joining', d.additional.reason)}
      ${row('Share contact details through Cadet Forces MIS', yn(d.consents.contactShare))}</dl>`);
  }
  out.push(`<p class="hint">The PDF will contain: ${esc(describe(d))}.</p>`);
  return out.join('');
}

function describe(d: D): string {
  const n = healthFormCount(d);
  const h = n ? `${n === 1 ? '' : `${n} × `}RAFAC Form 3822H` : '';
  return [joining(d) ? 'RAFAC Form 3822A' : '', h].filter(Boolean).join(' and ');
}

function surname(d: D): string {
  return d.cadet.fullName.trim().split(/\s+/).pop()?.toUpperCase() ?? '';
}

// ---------------------------------------------------------------------------

export function r3822Pack(mode: R3822Data['mode']): Pack<D, R3822Engine> {
  return {
    id: mode === 'joining' ? '3822a' : '3822h',
    name: mode === 'joining' ? 'Joining forms' : 'Health declaration',
    empty: () => emptyR3822(mode),
    steps: steps(),
    onChange(d, path) {
      // Ticking a condition with nothing described yet opens the first details block.
      if (path.startsWith('health.conditions.') && anyCondition(d) && !d.health.details.length) d.health.details.push(emptyHealthCondition());
    },
    actions: {
      'add-health': (d) => {
        if (d.health.details.length >= MAX_HEALTH_CONDITIONS) return;
        d.health.details.push(emptyHealthCondition());
        return `f-health-details-${d.health.details.length - 1}-name`;
      },
      'remove-health': (d, i) => {
        d.health.details.splice(i, 1);
      },
    },
    signers(d, today) {
      const cadet16 = cadetSigns3822H(d.cadet.dob, today);
      const first = esc(d.cadet.fullName.trim().split(/\s+/)[0] || 'The cadet');
      const list: SignerSpec[] = [];
      if (joining(d)) {
        list.push({
          id: 'parent',
          heading: 'Parent or guardian',
          notice: `The consent certificate must be signed by a parent or guardian with <strong>parental responsibility</strong>.${
            includesHealth(d) && cadet16 ? ` ${first} is 16 or over, so they sign the health declaration themselves (below).` : ''
          }`,
          declaration: DECL_3822A + (includesHealth(d) && !cadet16 ? DECL_3822H : ''),
        });
        if (includesHealth(d) && cadet16) {
          list.push({ id: 'cadet', heading: 'Cadet', notice: `${first} is 16 or over, so <strong>the cadet signs the health declaration</strong>.`, declaration: DECL_3822H });
        }
      } else {
        list.push(
          cadet16
            ? { id: 'cadet', heading: 'Cadet', notice: `${first} is 16 or over, so <strong>the cadet must sign this themselves</strong>.`, declaration: DECL_3822H }
            : { id: 'parent', heading: 'Parent or guardian', notice: `${first} is under 16, so <strong>a parent or guardian must sign</strong>.`, declaration: DECL_3822H },
        );
      }
      return list;
    },
    summary,
    async loadAssets(base) {
      const f = `${base}forms/`;
      const [mod, aPdf, aJson, hPdf, hJson, fontRegular] = await Promise.all([
        import('../pdf/r3822'),
        fetchBytes(`${f}RAFAC_Form_3822A.prepared.pdf`),
        fetchJson<Record<string, Widget[]>>(`${f}RAFAC_Form_3822A.fields.json`),
        fetchBytes(`${f}RAFAC_Form_3822H.prepared.pdf`),
        fetchJson<Record<string, Widget[]>>(`${f}RAFAC_Form_3822H.fields.json`),
        fetchBytes(`${base}fonts/LiberationSans-Regular.ttf`),
      ]);
      const [form3822A, form3822H] = await Promise.all([mod.Template.fromPrepared(aPdf, aJson), mod.Template.fromPrepared(hPdf, hJson)]);
      return { build3822: mod.build3822, assets: { form3822A, form3822H, fontRegular } };
    },
    build: (d, sigs, a) => a.build3822(d, sigs, a.assets),
    filename: (d) => `${['RAFAC', joining(d) ? '3822A' : '3822H', safeName(surname(d)), todayIso()].filter(Boolean).join('_')}.pdf`,
    subject: (d) => `${joining(d) ? 'Joining forms (3822A' + (includesHealth(d) ? ' & 3822H)' : ')') : 'Health declaration (3822H)'} – ${d.cadet.fullName}`,
    describe,
    mailBody: (d) =>
      [
        'Hello,',
        '',
        `Please find attached the completed ${describe(d)} for ${d.cadet.fullName}.`,
        '',
        'Thank you',
      ].join('\n'),
    hasData: (d) => Boolean(d.cadet.fullName || d.nok.fullName),
  };
}
