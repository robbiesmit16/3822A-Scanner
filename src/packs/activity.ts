import { StepDef } from '../app/engine';
import { MAX_MEDICATIONS, emptyCondition, ukDate } from '../model';
import {
  Common,
  activityFields,
  choosePractice,
  conditionExtraErrors,
  conditionFields,
  contactExtraErrors,
  contactFields,
  doctorFields,
} from '../steps';
import { Field, esc } from '../ui/fields';
import { row } from './common';

/**
 * Steps shared by the activity forms: TG Form 21 (cadet) and TG Form 22 (staff). Both have the
 * same activity, next of kin, doctor and health sections, and a TG Form 23 for each condition.
 * `you` words the questions for staff filling in their own form.
 */
export type ActivityData = Common & { hasConditions: '' | 'yes' | 'no' };

export const conditionList = (d: ActivityData) => (d.hasConditions === 'yes' ? d.conditions : []);

/** Activity details from a staff link. Returns true when they're complete, so they're locked. */
export function readActivity(d: ActivityData, q: URLSearchParams): boolean {
  const iso = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '');
  d.activity = {
    name: (q.get('activity') ?? '').slice(0, 60),
    location: (q.get('location') ?? '').slice(0, 50),
    dateFrom: iso(q.get('from')),
    dateTo: iso(q.get('to')),
  };
  const a = d.activity;
  return Boolean(a.name && a.location && a.dateFrom && a.dateTo && a.dateFrom <= a.dateTo);
}

export function startStep<D extends ActivityData>(intro: string, locked: () => boolean): StepDef<D> {
  return {
    id: 'start',
    title: 'Activity',
    next: 'Start',
    fields: () => activityFields(locked()),
    render: ({ data: d, fields }) => {
      const a = d.activity;
      if (locked()) {
        return `${intro}<h2>Activity</h2><dl class="summary">
          ${row('Activity', a.name)}${row('Location', a.location)}${row('Dates', `${ukDate(a.dateFrom)} to ${ukDate(a.dateTo)}`)}
        </dl>`;
      }
      return `${intro}<h2>Activity</h2><p class="hint">Copy these from the activity joining instructions.</p>${fields(activityFields(false))}`;
    },
  };
}

export function contactsStep<D extends ActivityData>(): StepDef<D> {
  return {
    id: 'contacts',
    title: 'Next of kin & contacts',
    fields: () => contactFields,
    validate: contactExtraErrors,
    render: ({ fields }) => `<h1 tabindex="-1">Next of kin &amp; contact details</h1>${fields(contactFields)}`,
  };
}

export function doctorStep<D extends ActivityData>(you = false): StepDef<D> {
  return {
    id: 'doctor',
    title: 'Doctor',
    fields: (d) => doctorFields(d, you),
    render: ({ data: d, fields }) => `<h1 tabindex="-1">${you ? 'Your doctor' : 'Cadet’s doctor'}</h1>${fields(doctorFields(d, you))}`,
  };
}

function hasConditionsField(you: boolean): Field<ActivityData> {
  return {
    path: 'hasConditions',
    label: you ? 'Do you currently have, or have you ever had, any of these?' : 'Does the cadet currently have, or have they ever had, any of these?',
    hint:
      'Allergies, asthma, behavioural problems, blackouts, chest conditions, diabetes, ear or sinus problems, epilepsy, fainting, headaches, heart conditions, muscular/skeletal problems, vision problems, any previous major illness, any previous major injury, or any condition not listed. If the activity is overseas, include any ongoing conditions from the past 12 months.',
    type: 'radio',
    required: true,
    options: [
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
    ],
  };
}

export function healthStep<D extends ActivityData>(you = false): StepDef<D> {
  return {
    id: 'health',
    title: 'Health',
    fields: (d) => [hasConditionsField(you), ...conditionList(d).flatMap((_, i) => conditionFields(i, d, you))],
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
            ${fields(conditionFields(i, d, you))}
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
        ${fields([hasConditionsField(you)])}
        ${
          d.hasConditions === 'yes'
            ? `<p>A separate TG Form 23 is completed for <strong>each</strong> condition.</p>${list}
               <button type="button" class="button button-secondary" data-action="pack:add-condition">Add another condition</button>`
            : ''
        }`;
    },
  };
}

/** Shared onChange: GP practice auto-fill, and the first condition when "yes" is chosen. */
export function activityOnChange(d: ActivityData, path: string): boolean | void {
  if (path === 'medical.practice') return choosePractice(d);
  if (path === 'hasConditions' && d.hasConditions === 'yes' && !d.conditions.length) d.conditions.push(emptyCondition());
}

export const healthActions: Record<string, (d: ActivityData, i: number) => string | void> = {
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
};

export const TG23_DECLARATION = `
  <h3>TG Form 23 – Health Declaration</h3>
  <p>I fully understand that the activities may be strenuous and conducted in environmental conditions such as dust,
  fumes, extremes of temperature and altitudes that may aggravate my condition. I confirm that I have consulted a
  healthcare professional if there is any doubt regarding my suitability of the activity or my fitness / ability to
  take part in the activity.</p>
  <p>Should there be any change in my condition after signing this declaration, I will inform the office in charge
  of the activity prior to travelling to the activity.</p>
  <p><strong>If travelling overseas:</strong> I understand that I must give full details of any conditions for which
  I have been treated in the preceding twelve months of any overseas activities.</p>`;

export function activitySummary(d: ActivityData, change: (id: string) => string, locked: boolean): string {
  const a = d.activity;
  return `
    <h2>Activity ${locked ? '' : change('start')}</h2>
    <dl class="summary">${row('Activity', a.name)}${row('Location', a.location)}${row('Dates', `${ukDate(a.dateFrom)} to ${ukDate(a.dateTo)}`)}</dl>`;
}

export function contactsDoctorSummary(d: ActivityData, change: (id: string) => string): string {
  const k = d.contacts;
  const m = d.medical;
  return `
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
    </dl>`;
}

export function healthSummary(d: ActivityData, change: (id: string) => string): string {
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
    <h2>Health ${change('health')}</h2>
    <dl class="summary">${row('TG Form 23s', String(conditionList(d).length))}</dl>
    ${conds}`;
}
