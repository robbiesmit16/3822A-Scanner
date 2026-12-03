import { Pack, SignerSpec } from '../app/engine';
import { CONFIG } from '../config';
import { FormData, cadetSignsOwnForm, emptyForm, submissionFilename, ukDate } from '../model';
import { cadetFields, fsmFields } from '../steps';
import { esc, visible } from '../ui/fields';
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
import { fetchBytes, row } from './common';

/** TG Form 21 (Activity Consent) + one TG Form 23 (Health Declaration) per condition. */
export type Tg21 = FormData & { hasConditions: '' | 'yes' | 'no' };

type Tg21Assets = {
  buildSubmission: typeof import('../pdf/build').buildSubmission;
  assets: import('../pdf/build').Assets;
};

export function tg21Pack(): Pack<Tg21, Tg21Assets> {
  let locked = false;
  return {
    id: 'tg21',
    name: 'Activity consent',
    empty: () => ({ ...emptyForm(), hasConditions: '' }),
    init(d, q) {
      locked = readActivity(d, q);
      return locked;
    },
    steps: [
      startStep<Tg21>(
        `<h1 tabindex="-1">Activity consent &amp; health forms</h1>
        <p class="lead">Use this to complete <strong>TG Form 21</strong> (Activity Consent) and, if needed,
        <strong>TG Form 23</strong> (Health Declaration) for a cadet attending a ${esc(CONFIG.squadronName)} activity.</p>
        ${privacyPanel()}
        <p>It takes about 10 minutes. You’ll need the cadet’s doctor’s details and, if the cadet has any medical conditions,
        details of medication.</p>`,
        () => locked,
      ),
      {
        id: 'cadet',
        title: 'Cadet details',
        fields: () => cadetFields,
        render: ({ fields }) => `<h1 tabindex="-1">Cadet details</h1>${fields(cadetFields)}`,
      },
      contactsStep<Tg21>(),
      doctorStep<Tg21>(),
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
      healthStep<Tg21>(),
    ],
    onChange: activityOnChange,
    actions: healthActions,
    signers(d, today): SignerSpec[] {
      const adult = cadetSignsOwnForm(d.cadet.dob, today);
      const name = esc(d.cadet.forenames || 'The cadet');
      const consent = adult
        ? 'I understand that I will be subject to RAF Air Cadets care and discipline and must conform to appearance standards required. I wish to participate in all appropriate activities.'
        : 'I give full consent to the above named cadet to attend the activity detailed above. I understand that he/she will be subject to RAF Air Cadets care and discipline and must conform to appearance standards required. Permission is given to participate in all appropriate activities.';
      const tg23 = conditionList(d).length ? TG23_DECLARATION : '';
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
      const c = d.cadet;
      return `
        ${activitySummary(d, change, locked)}
        <h2>Cadet ${change('cadet')}</h2>
        <dl class="summary">
          ${row('Name', `${c.rank} ${c.forenames} ${c.surname.toUpperCase()}`)}
          ${row('Date of birth', ukDate(c.dob))}${row('Gender', c.gender)}${row('Nationality', c.nationality)}
          ${row('Religion', c.religion)}${row('Special religious needs', c.religiousNeeds)}${row('Dietary requirements', c.dietary)}
          ${c.dbsNumber && visible(cadetFields.find((f) => f.path === 'cadet.dbsNumber')!, d) ? row('DBS number', c.dbsNumber) : ''}
          ${row('Unit', `${CONFIG.unit}, ${CONFIG.wing} Wing`)}
        </dl>
        ${contactsDoctorSummary(d, change)}
        <h2>Free school meals ${change('fsm')}</h2>
        <dl class="summary">${row('Claiming exemption', d.fsm.claim ? `Yes – NI number ${d.fsm.niNumber.toUpperCase()}` : 'No')}</dl>
        ${healthSummary(d, change)}`;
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
