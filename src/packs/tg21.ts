import { Pack, SignerSpec } from '../app/engine';
import { CONFIG } from '../config';
import { FormData, MAX_MEDICATIONS, cadetSignsOwnForm, emptyCondition, emptyForm, submissionFilename, ukDate } from '../model';
import {
  activityFields,
  cadetFields,
  choosePractice,
  conditionExtraErrors,
  conditionFields,
  contactExtraErrors,
  contactFields,
  doctorFields,
  fsmFields,
} from '../steps';
import { Field, esc, visible } from '../ui/fields';
import { fetchBytes, row } from './common';

/** TG Form 21 (Activity Consent) + one TG Form 23 (Health Declaration) per condition. */
export type Tg21 = FormData & { hasConditions: '' | 'yes' | 'no' };

type Tg21Assets = {
  buildSubmission: typeof import('../pdf/build').buildSubmission;
  assets: import('../pdf/build').Assets;
};

const hasConditionsField: Field<Tg21> = {
  path: 'hasConditions',
  label: 'Does the cadet currently have, or have they ever had, any of these?',
  hint:
    'Allergies, asthma, behavioural problems, blackouts, chest conditions, diabetes, ear or sinus problems, epilepsy, fainting, headaches, heart conditions, muscular/skeletal problems, vision problems, any previous major illness, any previous major injury, or any condition not listed. If the activity is overseas, include any ongoing conditions from the past 12 months.',
  type: 'radio',
  required: true,
  options: [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ],
};

const conditionList = (d: Tg21) => (d.hasConditions === 'yes' ? d.conditions : []);

export function tg21Pack(): Pack<Tg21, Tg21Assets> {
  let locked = false;
  return {
    id: 'tg21',
    name: 'Activity consent',
    empty: () => ({ ...emptyForm(), hasConditions: '' }),
    init(d, q) {
      const iso = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '');
      d.activity = {
        name: (q.get('activity') ?? '').slice(0, 60),
        location: (q.get('location') ?? '').slice(0, 50),
        dateFrom: iso(q.get('from')),
        dateTo: iso(q.get('to')),
      };
      const a = d.activity;
      locked = Boolean(a.name && a.location && a.dateFrom && a.dateTo && a.dateFrom <= a.dateTo);
      return locked;
    },
    steps: [
      {
        id: 'start',
        title: 'Activity',
        next: 'Start',
        fields: () => activityFields(locked),
        render: ({ data: d, fields }) => {
          const a = d.activity;
          const intro = `
            <h1 tabindex="-1">Activity consent &amp; health forms</h1>
            <p class="lead">Use this to complete <strong>TG Form 21</strong> (Activity Consent) and, if needed,
            <strong>TG Form 23</strong> (Health Declaration) for a cadet attending a ${esc(CONFIG.squadronName)} activity.</p>
            ${privacyPanel()}
            <p>It takes about 10 minutes. You’ll need the cadet’s doctor’s details and, if the cadet has any medical conditions,
            details of medication.</p>`;
          if (locked) {
            return `${intro}<h2>Activity</h2><dl class="summary">
              ${row('Activity', a.name)}${row('Location', a.location)}${row('Dates', `${ukDate(a.dateFrom)} to ${ukDate(a.dateTo)}`)}
            </dl>`;
          }
          return `${intro}<h2>Activity</h2><p class="hint">Copy these from the activity joining instructions.</p>${fields(activityFields(false))}`;
        },
      },
      {
        id: 'cadet',
        title: 'Cadet details',
        fields: () => cadetFields,
        render: ({ fields }) => `<h1 tabindex="-1">Cadet details</h1>${fields(cadetFields)}`,
      },
      {
        id: 'contacts',
        title: 'Next of kin & contacts',
        fields: () => contactFields,
        validate: contactExtraErrors,
        render: ({ fields }) => `<h1 tabindex="-1">Next of kin &amp; contact details</h1>${fields(contactFields)}`,
      },
      {
        id: 'doctor',
        title: 'Doctor',
        fields: doctorFields,
        render: ({ data: d, fields }) => `<h1 tabindex="-1">Cadet’s doctor</h1>${fields(doctorFields(d))}`,
      },
      {
        id: 'fsm',
        title: 'Free school meals',
        fields: () => fsmFields,
        render: ({ fields }) => `
          <h1 tabindex="-1">Free school meals</h1>
          <p>Cadets who are eligible for free school meals are exempted from paying cadet charges (including for food) when
          involved in activities with a residential element (JSP 456, Vol 2, Chap 14). For all other activities, food charges
          still apply.</p>
          <p>To claim the exemption, give your National Insurance number. Your signature on the declaration will also be used
          to sign the claim.</p>
          ${fields([{ path: 'fsm.claim', label: 'I wish to claim the free school meals exemption', type: 'checkbox' }, ...fsmFields])}`,
      },
      {
        id: 'health',
        title: 'Health',
        fields: (d) => [hasConditionsField, ...conditionList(d).flatMap((_, i) => conditionFields(i, d))],
        validate: (d) => {
          const errs = new Map<string, string>();
          if (d.hasConditions === 'yes') d.conditions.forEach((_, i) => conditionExtraErrors(i, d).forEach((v, k) => errs.set(k, v)));
          return errs;
        },
        render: ({ data: d, fields }) => {
          const list = conditionList(d)
            .map(
              (c, i) => `
              <section class="condition" aria-labelledby="cond-${i}">
                <h2 id="cond-${i}">TG Form 23 – condition ${i + 1}${c.condition ? `: ${esc(c.condition)}` : ''}</h2>
                ${fields(conditionFields(i, d))}
                <div class="condition-actions">
                  ${
                    c.medications.length < MAX_MEDICATIONS
                      ? `<button type="button" class="button button-secondary" data-action="pack:add-med" data-index="${i}">Add another medication</button>`
                      : ''
                  }
                  ${
                    d.conditions.length > 1
                      ? `<button type="button" class="button button-warning" data-action="pack:remove-condition" data-index="${i}">Remove this condition</button>`
                      : ''
                  }
                </div>
              </section>`,
            )
            .join('');
          return `
            <h1 tabindex="-1">Health</h1>
            ${fields([hasConditionsField])}
            ${
              d.hasConditions === 'yes'
                ? `<p>A separate TG Form 23 is completed for <strong>each</strong> condition.</p>${list}
                   <button type="button" class="button button-secondary" data-action="pack:add-condition">Add another condition</button>`
                : ''
            }`;
        },
      },
    ],
    onChange(d, path) {
      if (path === 'medical.practice') return choosePractice(d);
      if (path === 'hasConditions' && d.hasConditions === 'yes' && !d.conditions.length) d.conditions.push(emptyCondition());
    },
    actions: {
      'add-condition': (d) => {
        d.conditions.push(emptyCondition());
        return `f-conditions-${d.conditions.length - 1}-condition`;
      },
      'remove-condition': (d, i) => {
        d.conditions.splice(i, 1);
      },
      'add-med': (d, i) => {
        const meds = d.conditions[i].medications;
        if (meds.length >= MAX_MEDICATIONS) return;
        meds.push({ name: '', dosage: '', storage: '' });
        return `f-conditions-${i}-medications-${meds.length - 1}-name`;
      },
    },
    signers(d, today): SignerSpec[] {
      const adult = cadetSignsOwnForm(d.cadet.dob, today);
      const name = esc(d.cadet.forenames || 'The cadet');
      const consent = adult
        ? 'I understand that I will be subject to RAF Air Cadets care and discipline and must conform to appearance standards required. I wish to participate in all appropriate activities.'
        : 'I give full consent to the above named cadet to attend the activity detailed above. I understand that he/she will be subject to RAF Air Cadets care and discipline and must conform to appearance standards required. Permission is given to participate in all appropriate activities.';
      const tg23 = conditionList(d).length
        ? `<h3>TG Form 23 – Health Declaration</h3>
          <p>I fully understand that the activities may be strenuous and conducted in environmental conditions such as dust,
          fumes, extremes of temperature and altitudes that may aggravate my condition. I confirm that I have consulted a
          healthcare professional if there is any doubt regarding my suitability of the activity or my fitness / ability to
          take part in the activity.</p>
          <p>Should there be any change in my condition after signing this declaration, I will inform the office in charge
          of the activity prior to travelling to the activity.</p>
          <p><strong>If travelling overseas:</strong> I understand that I must give full details of any conditions for which
          I have been treated in the preceding twelve months of any overseas activities.</p>`
        : '';
      return [
        {
          id: adult ? 'cadet' : 'parent',
          heading: adult ? 'Cadet' : 'Parent or guardian',
          notice: adult
            ? `${name} is 18 or over, so <strong>the cadet must sign this themselves</strong>.`
            : `${name} is under 18, so <strong>a parent or guardian must sign</strong>.`,
          declaration: `
            <h3>TG Form 21 – Declaration</h3>
            <p>I understand that I/my son/daughter/ward should arrive at the activity sufficiently prepared and physically fit
            to take a full part in the activity. In all cases, it should be noted that RAFAC’s legal responsibility for cadets
            begins on arrival at an activity or when met by RAFAC staff, eg at a rail station or RAFAC transport pick up point
            where the vehicle is driven by RAFAC staff under the terms of ‘business use’. As such, it should be noted that it is
            parental/carers’ responsibility to ensure that any joining travel arrangements are considered safe and that the
            proposed journey is within the abilities of the cadet involved. I have declared all medical matters that may affect
            participation. I will inform the officer in charge of any additional medical matter that may occur after signing
            this form. The names given above are the cadet’s legal names.</p>
            <p><strong>${adult ? 'Cadet age 18 or above' : 'Cadet below the age of 18'}:</strong> ${consent}</p>
            ${tg23}
            ${d.fsm.claim ? '<p>My signature will also be applied to the free school meals exemption claim.</p>' : ''}`,
        },
      ];
    },
    summary(d, change) {
      const a = d.activity;
      const c = d.cadet;
      const k = d.contacts;
      const m = d.medical;
      const conds = conditionList(d)
        .map(
          (cd, i) => `
          <h3>TG Form 23 – condition ${i + 1}: ${esc(cd.condition)} ${change('health')}</h3>
          <dl class="summary">
            ${row(
              'Medication',
              cd.medications
                .filter((x) => x.name.trim())
                .map((x) => `${x.name} – ${x.dosage}${x.storage ? ` (${x.storage})` : ''}`)
                .join('\n') || 'None',
            )}
            ${row('Routine activities', cd.affectedRoutine)}
            ${row('Strenuous activities', cd.affectedStrenuous)}
            ${row('Healthcare advice sought', cd.soughtAdvice === 'yes' ? `Yes: ${cd.adviceDetails}` : 'No')}
            ${row('Additional information', cd.additionalInfo)}
          </dl>`,
        )
        .join('');
      return `
        <h2>Activity ${locked ? '' : change('start')}</h2>
        <dl class="summary">${row('Activity', a.name)}${row('Location', a.location)}${row('Dates', `${ukDate(a.dateFrom)} to ${ukDate(a.dateTo)}`)}</dl>
        <h2>Cadet ${change('cadet')}</h2>
        <dl class="summary">
          ${row('Name', `${c.rank} ${c.forenames} ${c.surname.toUpperCase()}`)}
          ${row('Date of birth', ukDate(c.dob))}${row('Gender', c.gender)}${row('Nationality', c.nationality)}
          ${row('Religion', c.religion)}${row('Special religious needs', c.religiousNeeds)}${row('Dietary requirements', c.dietary)}
          ${c.dbsNumber && visible(cadetFields.find((f) => f.path === 'cadet.dbsNumber')!, d) ? row('DBS number', c.dbsNumber) : ''}
          ${row('Unit', `${CONFIG.unit}, ${CONFIG.wing} Wing`)}
        </dl>
        <h2>Next of kin &amp; contacts ${change('contacts')}</h2>
        <dl class="summary">
          ${row('Next of kin', `${k.nokName} (${k.nokRelationship})`)}${row('Home address', k.homeAddress)}
          ${row('Home telephone', k.homePhone)}${row('Mobile telephone', k.mobilePhone)}${row('Email', k.email)}
          ${row('Alternative contact', k.altContact)}
        </dl>
        <h2>Doctor ${change('doctor')}</h2>
        <dl class="summary">
          ${row('NHS number', m.nhsNumber)}${row('Surgery', m.surgery)}${row('Doctor’s name', m.doctorName)}
          ${row('Address', m.doctorAddress)}${row('Telephone', m.doctorPhone)}
        </dl>
        <h2>Free school meals ${change('fsm')}</h2>
        <dl class="summary">${row('Claiming exemption', d.fsm.claim ? `Yes – NI number ${d.fsm.niNumber.toUpperCase()}` : 'No')}</dl>
        <h2>Health ${change('health')}</h2>
        <dl class="summary">${row('TG Form 23s', String(conditionList(d).length))}</dl>
        ${conds}`;
    },
    async loadAssets(base) {
      const [mod, tg21Template, fontRegular, fontBold] = await Promise.all([
        import('../pdf/build'),
        fetchBytes(`${base}forms/TG_Form_021.pdf`),
        fetchBytes(`${base}fonts/LiberationSans-Regular.ttf`),
        fetchBytes(`${base}fonts/LiberationSans-Bold.ttf`),
      ]);
      return { buildSubmission: mod.buildSubmission, assets: { tg21Template, fontRegular, fontBold } };
    },
    build(d, sigs, a) {
      const signature = sigs.cadet ?? sigs.parent ?? null;
      const out: FormData = { ...d, conditions: conditionList(d), signature };
      return a.buildSubmission(out, a.assets);
    },
    filename: (d) => submissionFilename(d),
    subject: (d) => `${conditionList(d).length ? 'TG Form 21 & 23' : 'TG Form 21'} – Cdt ${d.cadet.surname.toUpperCase()} – ${d.activity.name}`,
    describe: (d) => (conditionList(d).length ? `TG Form 21 and ${conditionList(d).length} × TG Form 23` : 'TG Form 21'),
    mailBody: (d) =>
      [
        'Hello,',
        '',
        `Please find attached the completed ${
          conditionList(d).length ? `TG Form 21 and ${conditionList(d).length} TG Form 23(s)` : 'TG Form 21'
        } for ${d.cadet.rank} ${d.cadet.surname.toUpperCase()}, for ${d.activity.name} (${ukDate(d.activity.dateFrom)} – ${ukDate(d.activity.dateTo)}).`,
        '',
        'Thank you',
      ].join('\n'),
    hasData: (d) => Boolean(d.cadet.surname || d.contacts.nokName),
  };
}

export function privacyPanel(): string {
  return `
    <div class="panel">
      <h2>How your information is handled</h2>
      <ul>
        <li>Everything you type stays in this browser tab. This website has no server, no database, no cookies and no tracking.</li>
        <li>At the end, a PDF is created on your device. You email it to <strong>${esc(CONFIG.inbox)}</strong> yourself.</li>
        <li>Closing or refreshing this tab erases your answers.</li>
      </ul>
      <p>Once received, the squadron handles the form under the RAFAC privacy notice, as with the paper form.</p>
    </div>`;
}
