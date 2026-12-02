import './styles.css';
import { CONFIG } from './config';
import {
  FormData,
  MAX_MEDICATIONS,
  cadetSignsOwnForm,
  emptyCondition,
  emptyForm,
  submissionFilename,
  todayIso,
  ukDate,
} from './model';
import {
  activityFields,
  cadetFields,
  conditionExtraErrors,
  conditionFields,
  contactExtraErrors,
  contactFields,
  doctorFields,
  fsmFields,
} from './steps';
import { Field, errorSummary, esc, getPath, renderField, setPath, validateFields, visible } from './ui/fields';
import { SignatureField } from './ui/signature';

// ---------------------------------------------------------------------------
// State — held in memory only. Nothing is written to storage or sent anywhere.
// ---------------------------------------------------------------------------

type StepId = 'start' | 'cadet' | 'contacts' | 'doctor' | 'fsm' | 'health' | 'sign' | 'review' | 'send';
const STEPS: { id: StepId; title: string }[] = [
  { id: 'start', title: 'Activity' },
  { id: 'cadet', title: 'Cadet details' },
  { id: 'contacts', title: 'Next of kin & contacts' },
  { id: 'doctor', title: 'Doctor' },
  { id: 'fsm', title: 'Free school meals' },
  { id: 'health', title: 'Health' },
  { id: 'sign', title: 'Declaration & signature' },
  { id: 'review', title: 'Check your answers' },
  { id: 'send', title: 'Send to the squadron' },
];

let data: FormData = emptyForm();
let step = 0;
let errors = new Map<string, string>();
let hasConditions: '' | 'yes' | 'no' = '';
let agreed = false;
let signaturePreviewUrl: string | null = null;
let pdfUrl: string | null = null;
let pdfBytes: Uint8Array | null = null;
let signatureField: SignatureField | null = null;
let resignNotice = false;
let returnToReview = false;
let signatureName = '';

const app = document.getElementById('app')!;
const locked = loadActivityFromUrl();

function loadActivityFromUrl(): boolean {
  const q = new URLSearchParams(location.search);
  const iso = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '');
  data.activity = {
    name: (q.get('activity') ?? '').slice(0, 60),
    location: (q.get('location') ?? '').slice(0, 50),
    dateFrom: iso(q.get('from')),
    dateTo: iso(q.get('to')),
  };
  const a = data.activity;
  return Boolean(a.name && a.location && a.dateFrom && a.dateTo && a.dateFrom <= a.dateTo);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function fieldsFor(id: StepId): Field[] {
  switch (id) {
    case 'start':
      return activityFields(locked);
    case 'cadet':
      return cadetFields;
    case 'contacts':
      return contactFields;
    case 'doctor':
      return doctorFields;
    case 'fsm':
      return fsmFields;
    case 'health':
      return hasConditions === 'yes' ? data.conditions.flatMap((_, i) => conditionFields(i, data)) : [];
    default:
      return [];
  }
}

function fields(list: Field[]): string {
  // UI-only values (declaration tick, signer's name) are rendered alongside the form data.
  const view = { ...data, agreed, signatureName } as FormData;
  return `<div class="grid">${list.map((f) => renderField(f, view, errors.get(f.path))).join('')}</div>`;
}

function nav(opts: { next?: string; back?: boolean } = {}): string {
  const back = opts.back === false || step === 0 ? '' : `<button type="button" class="button button-secondary" data-action="back">Back</button>`;
  const next = opts.next === '' ? '' : `<button type="submit" class="button">${esc(opts.next ?? (returnToReview ? 'Save and return to summary' : 'Continue'))}</button>`;
  return `<div class="nav">${next}${back}</div>`;
}

function progress(): string {
  const n = STEPS.length;
  return `<p class="progress">Step ${step + 1} of ${n}</p>`;
}

function render(focusHeading = true): void {
  signatureField?.destroy();
  signatureField = null;
  const id = STEPS[step].id;
  const body = RENDERERS[id]();
  app.innerHTML = `${progress()}${errorSummary(errors)}<form novalidate data-step="${id}">${body}</form>`;
  afterRender(id);
  updateCounters();
  if (errors.size) (app.querySelector('.error-summary') as HTMLElement | null)?.focus();
  else if (focusHeading) (app.querySelector('h1') as HTMLElement | null)?.focus();
}

const RENDERERS: Record<StepId, () => string> = {
  start() {
    const a = data.activity;
    const intro = `
      <h1 tabindex="-1">Activity consent &amp; health forms</h1>
      <p class="lead">Use this to complete <strong>TG Form 21</strong> (Activity Consent) and, if needed,
      <strong>TG Form 23</strong> (Health Declaration) for a cadet attending a ${esc(CONFIG.squadronName)} activity.</p>
      <div class="panel">
        <h2>How your information is handled</h2>
        <ul>
          <li>Everything you type stays in this browser tab. This website has no server, no database, no cookies and no tracking.</li>
          <li>At the end, a PDF is created on your device. You email it to <strong>${esc(CONFIG.inbox)}</strong> yourself.</li>
          <li>Closing or refreshing this tab erases your answers.</li>
        </ul>
        <p>Once received, the squadron handles the form under the RAFAC privacy notice, as with the paper form.</p>
      </div>
      <p>It takes about 10 minutes. You’ll need the cadet’s doctor’s details and, if the cadet has any medical conditions,
      details of medication.</p>`;
    if (locked) {
      return `${intro}
        <h2>Activity</h2>
        <dl class="summary">
          ${row('Activity', a.name)}${row('Location', a.location)}${row('Dates', `${ukDate(a.dateFrom)} to ${ukDate(a.dateTo)}`)}
        </dl>
        ${nav({ next: 'Start' })}`;
    }
    return `${intro}<h2>Activity</h2><p class="hint">Copy these from the activity joining instructions.</p>${fields(activityFields(false))}${nav({
      next: 'Start',
    })}`;
  },

  cadet: () => `<h1 tabindex="-1">Cadet details</h1>${fields(cadetFields)}${nav()}`,

  contacts: () => `<h1 tabindex="-1">Next of kin &amp; contact details</h1>${fields(contactFields)}${nav()}`,

  doctor: () => `<h1 tabindex="-1">Cadet’s doctor</h1>${fields(doctorFields)}${nav()}`,

  fsm: () => `
    <h1 tabindex="-1">Free school meals</h1>
    <p>Cadets who are eligible for free school meals are exempted from paying cadet charges (including for food) when
    involved in activities with a residential element (JSP 456, Vol 2, Chap 14). For all other activities, food charges
    still apply.</p>
    <p>To claim the exemption, give your National Insurance number. Your signature on the declaration will also be used
    to sign the claim.</p>
    ${fields([
      {
        path: 'fsm.claim',
        label: 'I wish to claim the free school meals exemption',
        type: 'checkbox',
      },
      ...fsmFields,
    ])}
    ${nav()}`,

  health() {
    const list =
      hasConditions === 'yes'
        ? data.conditions
            .map(
              (c, i) => `
          <section class="condition" aria-labelledby="cond-${i}">
            <h2 id="cond-${i}">TG Form 23 – condition ${i + 1}${c.condition ? `: ${esc(c.condition)}` : ''}</h2>
            ${fields(conditionFields(i, data))}
            <div class="condition-actions">
              ${
                c.medications.length < MAX_MEDICATIONS
                  ? `<button type="button" class="button button-secondary" data-action="add-med" data-index="${i}">Add another medication</button>`
                  : ''
              }
              ${
                data.conditions.length > 1
                  ? `<button type="button" class="button button-warning" data-action="remove-condition" data-index="${i}">Remove this condition</button>`
                  : ''
              }
            </div>
          </section>`,
            )
            .join('') +
          `<button type="button" class="button button-secondary" data-action="add-condition">Add another condition</button>`
        : '';
    const gateError = errors.get('hasConditions');
    return `
      <h1 tabindex="-1">Health</h1>
      <fieldset class="field${gateError ? ' field-error' : ''}">
        <legend>Does the cadet currently have, or have they ever had, any of these?</legend>
        <p class="hint">Allergies, asthma, behavioural problems, blackouts, chest conditions, diabetes, ear or sinus
        problems, epilepsy, fainting, headaches, heart conditions, muscular/skeletal problems, vision problems, any
        previous major illness, any previous major injury, or any condition not listed.</p>
        <p class="hint">If the activity is overseas, include any ongoing conditions from the past 12 months.</p>
        ${gateError ? `<p class="error-message"><span class="visually-hidden">Error:</span> ${esc(gateError)}</p>` : ''}
        <div class="radios">
          <label class="radio"><input type="radio" id="f-hasConditions" name="hasConditions" data-gate value="yes"${
            hasConditions === 'yes' ? ' checked' : ''
          }> <span>Yes</span></label>
          <label class="radio"><input type="radio" name="hasConditions" data-gate value="no"${
            hasConditions === 'no' ? ' checked' : ''
          }> <span>No</span></label>
        </div>
      </fieldset>
      ${hasConditions === 'yes' ? '<p>A separate TG Form 23 is completed for <strong>each</strong> condition.</p>' : ''}
      ${list}
      ${nav()}`;
  },

  sign() {
    const today = todayIso();
    const adult = cadetSignsOwnForm(data.cadet.dob, today);
    const who = adult
      ? `<p class="notice">${esc(data.cadet.forenames)} is 18 or over, so <strong>the cadet must sign this themselves</strong>.</p>`
      : `<p class="notice">${esc(data.cadet.forenames)} is under 18, so <strong>a parent or guardian must sign</strong>.</p>`;
    const consent = adult
      ? 'I understand that I will be subject to RAF Air Cadets care and discipline and must conform to appearance standards required. I wish to participate in all appropriate activities.'
      : 'I give full consent to the above named cadet to attend the activity detailed above. I understand that he/she will be subject to RAF Air Cadets care and discipline and must conform to appearance standards required. Permission is given to participate in all appropriate activities.';
    const tg23 = data.conditions.length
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
    const existing = data.signature && signaturePreviewUrl;
    const sigErr = errors.get('signature');
    return `
      <h1 tabindex="-1">Declaration &amp; signature</h1>
      ${resignNotice ? '<p class="notice notice-warning">You changed some answers after signing, so please read the declaration and sign again.</p>' : ''}
      ${who}
      <div class="declaration">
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
        ${data.fsm.claim ? '<p>My signature will also be applied to the free school meals exemption claim.</p>' : ''}
      </div>
      ${fields([
        {
          path: 'agreed',
          label: 'I have read and agree to the declaration above',
          type: 'checkbox',
          required: true,
          ui: true,
        },
      ])}
      ${fields([
        {
          path: 'signatureName',
          label: adult ? 'Cadet’s full name' : 'Parent or guardian’s full name',
          hint: 'This will appear in block capitals on the form',
          required: true,
          maxlength: 40,
          autocomplete: adult ? 'off' : 'name',
          ui: true,
        },
      ])}
      <div class="field${sigErr ? ' field-error' : ''}" id="f-signature">
        <p class="label">Signature</p>
        <p class="hint">Sign with your finger, or a mouse or trackpad.</p>
        ${sigErr ? `<p class="error-message"><span class="visually-hidden">Error:</span> ${esc(sigErr)}</p>` : ''}
        ${
          existing
            ? `<div class="signature-preview"><img src="${signaturePreviewUrl}" alt="Your signature"></div>
               <button type="button" class="button button-secondary" data-action="resign">Sign again</button>`
            : `<div class="signature-box"><canvas id="signature-canvas" aria-label="Signature area"></canvas><span class="signature-line" aria-hidden="true">✕</span></div>
               <button type="button" class="button button-secondary" data-action="clear-signature">Clear signature</button>`
        }
      </div>
      <p>Date of signature: <strong>${ukDate(today)}</strong></p>
      ${nav()}`;
  },

  review() {
    const a = data.activity;
    const c = data.cadet;
    const k = data.contacts;
    const m = data.medical;
    const change = (s: StepId) => `<a href="#" data-goto="${s}">Change<span class="visually-hidden"> ${esc(s)}</span></a>`;
    const conds = data.conditions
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
    const sig = data.signature!;
    return `
      <h1 tabindex="-1">Check your answers</h1>
      <h2>Activity ${locked ? '' : change('start')}</h2>
      <dl class="summary">${row('Activity', a.name)}${row('Location', a.location)}${row('Dates', `${ukDate(a.dateFrom)} to ${ukDate(a.dateTo)}`)}</dl>
      <h2>Cadet ${change('cadet')}</h2>
      <dl class="summary">
        ${row('Name', `${c.rank} ${c.forenames} ${c.surname.toUpperCase()}`)}
        ${row('Date of birth', ukDate(c.dob))}${row('Gender', c.gender)}${row('Nationality', c.nationality)}
        ${row('Religion', c.religion)}${row('Special religious needs', c.religiousNeeds)}${row('Dietary requirements', c.dietary)}
        ${c.dbsNumber && visible(cadetFields.find((f) => f.path === 'cadet.dbsNumber')!, data) ? row('DBS number', c.dbsNumber) : ''}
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
      <dl class="summary">${row('Claiming exemption', data.fsm.claim ? `Yes – NI number ${data.fsm.niNumber.toUpperCase()}` : 'No')}</dl>
      <h2>Health ${change('health')}</h2>
      <dl class="summary">${row('TG Form 23s', String(data.conditions.length))}</dl>
      ${conds}
      <h2>Signature ${change('sign')}</h2>
      <dl class="summary">
        ${row('Signed by', `${sig.name.toUpperCase()} (${cadetSignsOwnForm(c.dob, sig.date) ? 'cadet' : 'parent / guardian'})`)}
        ${row('Date', ukDate(sig.date))}
      </dl>
      ${signaturePreviewUrl ? `<div class="signature-preview"><img src="${signaturePreviewUrl}" alt="Your signature"></div>` : ''}
      ${nav({ next: 'Create PDF' })}`;
  },

  send() {
    const share = canShareFiles()
      ? `<li><button type="button" class="button" data-action="share">Share PDF to your email app</button>
          <p class="hint">Choose your email app, then send it to <strong>${esc(CONFIG.inbox)}</strong>.</p></li>`
      : '';
    return `
      <h1 tabindex="-1">Send the form to the squadron</h1>
      <div class="panel panel-success"><p>Your PDF is ready: <strong>${esc(filename())}</strong>
      (${data.conditions.length ? `TG Form 21 and ${data.conditions.length} × TG Form 23` : 'TG Form 21'}).</p></div>
      <ol class="send-steps">
        ${share}
        <li><a class="button${share ? ' button-secondary' : ''}" href="${pdfUrl}" download="${esc(filename())}" data-action="download">Download the PDF</a>
          <p class="hint">Open it to check it looks right.</p></li>
        <li><a class="button button-secondary" href="${mailto()}">Open a new email to the squadron</a>
          <p class="hint">Then <strong>attach the PDF you downloaded</strong> and send. If the button doesn’t work,
          email <strong>${esc(CONFIG.inbox)}</strong>
          <button type="button" class="link-button" data-action="copy-address">copy address</button>.</p></li>
      </ol>
      <div class="panel">
        <h2>When you’ve sent it</h2>
        <p>Clear the form so nobody else using this device can see it. Also consider deleting the downloaded PDF from
        your downloads folder once the email has gone.</p>
        <button type="button" class="button button-warning" data-action="finish">Clear everything and finish</button>
      </div>
      ${nav({ next: '' })}`;
  },
};

function row(label: string, value: string): string {
  const v = value?.trim() ? esc(value).replace(/\n/g, '<br>') : '<span class="muted">Not given</span>';
  return `<div class="summary-row"><dt>${esc(label)}</dt><dd>${v}</dd></div>`;
}

function afterRender(id: StepId): void {
  if (id === 'sign') {
    const canvas = document.getElementById('signature-canvas') as HTMLCanvasElement | null;
    if (canvas) signatureField = new SignatureField(canvas, () => undefined);
  }
}

function updateCounters(): void {
  app.querySelectorAll<HTMLElement>('[data-counter-for]').forEach((el) => {
    const input = document.getElementById(el.dataset.counterFor!) as HTMLTextAreaElement | null;
    if (!input) return;
    const left = input.maxLength - input.value.length;
    el.textContent = `${left} character${left === 1 ? '' : 's'} remaining`;
    el.classList.toggle('counter-low', left < 30);
  });
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

app.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.hasAttribute('data-gate')) return;
  const path = el.dataset.path;
  if (!path) return;
  if (el.hasAttribute('data-ui')) {
    if (path === 'agreed') agreed = el.checked;
    if (path === 'signatureName') signatureName = el.value;
    return;
  }
  const value = el.type === 'checkbox' ? el.checked : el.value;
  setPath(data, path, value);
  invalidateSignature();
  updateCounters();
});

app.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.hasAttribute('data-gate')) {
    hasConditions = el.value as 'yes' | 'no';
    if (hasConditions === 'yes' && !data.conditions.length) data.conditions.push(emptyCondition());
    invalidateSignature();
    errors.delete('hasConditions');
    render(false);
    return;
  }
  // Re-render where visibility depends on the answer (FSM, advice yes/no, DOB → DBS).
  const path = el.dataset.path ?? '';
  if (el.type === 'radio' || el.type === 'checkbox' || path === 'cadet.dob') {
    if (el.hasAttribute('data-ui')) return;
    render(false);
    document.getElementById(el.id)?.focus();
  }
});

app.addEventListener('click', async (e) => {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action],[data-goto]');
  if (!target) return;
  if (target.dataset.goto) {
    e.preventDefault();
    returnToReview = true;
    goTo(STEPS.findIndex((s) => s.id === target.dataset.goto));
    return;
  }
  const i = Number(target.dataset.index);
  switch (target.dataset.action) {
    case 'back':
      history.back();
      break;
    case 'add-condition':
      data.conditions.push(emptyCondition());
      invalidateSignature();
      render(false);
      document.getElementById(`f-conditions-${data.conditions.length - 1}-condition`)?.focus();
      break;
    case 'remove-condition':
      data.conditions.splice(i, 1);
      invalidateSignature();
      errors.clear();
      render(false);
      break;
    case 'add-med':
      if (data.conditions[i].medications.length < MAX_MEDICATIONS) {
        data.conditions[i].medications.push({ name: '', dosage: '', storage: '' });
        invalidateSignature();
        render(false);
        document.getElementById(`f-conditions-${i}-medications-${data.conditions[i].medications.length - 1}-name`)?.focus();
      }
      break;
    case 'clear-signature':
      signatureField?.clear();
      break;
    case 'resign':
      clearSignature();
      render(false);
      break;
    case 'share':
      await sharePdf();
      break;
    case 'copy-address':
      await navigator.clipboard?.writeText(CONFIG.inbox);
      target.textContent = 'copied';
      break;
    case 'finish':
      finish();
      break;
  }
});

app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = STEPS[step].id;
  errors = validateStep(id);
  if (id === 'sign' && !errors.size) {
    const png = signatureField ? await signatureField.toPng() : null;
    if (!data.signature && !png) {
      errors.set('signature', 'Sign in the box');
    } else if (png) {
      data.signature = { png, name: signatureName.trim(), date: todayIso() };
      setSignaturePreview(png);
      resignNotice = false;
    } else if (data.signature) {
      data.signature.name = signatureName.trim();
    }
  }
  if (id === 'review') {
    // Re-check every step in case something was skipped or changed.
    for (const s of STEPS.slice(0, STEPS.findIndex((x) => x.id === 'sign') + 1)) {
      const stepErrors = validateStep(s.id);
      if (stepErrors.size || (s.id === 'sign' && !data.signature)) {
        returnToReview = true;
        goTo(STEPS.findIndex((x) => x.id === s.id));
        errors = stepErrors;
        render(false);
        return;
      }
    }
  }
  if (errors.size) {
    render(false);
    return;
  }
  if (id === 'review') {
    await generate();
    if (pdfUrl) goTo(step + 1);
    return;
  }
  if (returnToReview && id !== 'sign') {
    // Editing from the summary: go straight back, via the signature step if the change voided the signature.
    goTo(STEPS.findIndex((x) => x.id === (data.signature ? 'review' : 'sign')));
    return;
  }
  goTo(step + 1);
});

function validateStep(id: StepId): Map<string, string> {
  const errs = validateFields(fieldsFor(id), data);
  if (id === 'contacts') for (const [k, v] of contactExtraErrors(data)) if (!errs.has(k)) errs.set(k, v);
  if (id === 'health') {
    if (!hasConditions) errs.set('hasConditions', 'Select yes if the cadet has, or has had, any of the conditions listed');
    if (hasConditions === 'yes') data.conditions.forEach((_, i) => conditionExtraErrors(i, data).forEach((v, k) => errs.has(k) || errs.set(k, v)));
  }
  if (id === 'sign') {
    if (!agreed) errs.set('agreed', 'You must agree to the declaration');
    if (!signatureName.trim()) errs.set('signatureName', 'Enter your full name');
  }
  return errs;
}

function goTo(index: number, push = true): void {
  if (index < 0 || index >= STEPS.length) return;
  step = index;
  errors = new Map();
  if (push) history.pushState({ step }, '', `#${STEPS[step].id}`);
  if (STEPS[step].id === 'review' || STEPS[step].id === 'send') returnToReview = false;
  if (STEPS[step].id === 'send' && !pdfUrl) {
    step = STEPS.findIndex((s) => s.id === 'review');
  }
  render();
  window.scrollTo(0, 0);
}

window.addEventListener('popstate', (e) => {
  const s = (e.state as { step?: number } | null)?.step ?? 0;
  goTo(s, false);
});

// Warn before leaving with unsent answers.
window.addEventListener('beforeunload', (e) => {
  if (data.cadet.surname || data.contacts.nokName) {
    e.preventDefault();
  }
});

// ---------------------------------------------------------------------------
// Signature + PDF
// ---------------------------------------------------------------------------

function setSignaturePreview(png: Uint8Array): void {
  if (signaturePreviewUrl) URL.revokeObjectURL(signaturePreviewUrl);
  signaturePreviewUrl = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
}

function clearSignature(): void {
  if (data.signature) data.signature.png.fill(0);
  data.signature = null;
  if (signaturePreviewUrl) URL.revokeObjectURL(signaturePreviewUrl);
  signaturePreviewUrl = null;
  discardPdf();
}

/** Any change after signing means the signer must re-confirm the declaration. */
function invalidateSignature(): void {
  discardPdf();
  if (!data.signature) return;
  clearSignature();
  agreed = false;
  resignNotice = true;
}

function discardPdf(): void {
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  pdfUrl = null;
  pdfBytes?.fill(0);
  pdfBytes = null;
}

// ---------------------------------------------------------------------------
// PDF engine: the code, blank form and fonts are loaded as soon as the page opens
// and kept in memory, so creating the PDF never depends on the network. This means
// a site update (which renames the code files) can't break a form that is already
// open, and a parent who loses signal part-way through can still finish.
// ---------------------------------------------------------------------------

type Engine = { buildSubmission: typeof import('./pdf/build').buildSubmission; assets: import('./pdf/build').Assets };
let engine: Promise<Engine> | null = null;

function loadEngine(): Promise<Engine> {
  if (!engine) {
    const base = import.meta.env.BASE_URL;
    engine = Promise.all([
      import('./pdf/build'),
      fetchBytes(`${base}forms/TG_Form_021.pdf`),
      fetchBytes(`${base}fonts/LiberationSans-Regular.ttf`),
      fetchBytes(`${base}fonts/LiberationSans-Bold.ttf`),
    ]).then(([mod, tg21Template, fontRegular, fontBold]) => ({
      buildSubmission: mod.buildSubmission,
      assets: { tg21Template, fontRegular, fontBold },
    }));
    // Let a failed load be retried later (for example once the signal is back).
    engine.catch(() => {
      engine = null;
    });
  }
  return engine;
}

async function generate(): Promise<void> {
  const button = app.querySelector<HTMLButtonElement>('button[type=submit]');
  if (button) {
    button.disabled = true;
    button.textContent = 'Creating PDF…';
  }
  try {
    const { buildSubmission, assets } = await loadEngine();
    if (hasConditions !== 'yes') data.conditions = [];
    discardPdf();
    pdfBytes = await buildSubmission(data, assets);
    pdfUrl = URL.createObjectURL(new Blob([pdfBytes as BlobPart], { type: 'application/pdf' }));
  } catch (err) {
    console.error(err);
    const detail = err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 160) : String(err).slice(0, 160);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    errors = new Map([
      [
        '_',
        offline
          ? 'The PDF could not be created because this device is offline. Your answers are still here — reconnect and press “Create PDF” again.'
          : `Sorry, the PDF could not be created. Press “Create PDF” to try again. If it keeps happening, tell the squadron this message: ${detail}`,
      ],
    ]);
    render(false);
  }
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url.split('/').pop()} (HTTP ${res.status})`);
  return res.arrayBuffer();
}

function filename(): string {
  return submissionFilename(data);
}

function subject(): string {
  const forms = data.conditions.length ? 'TG Form 21 & 23' : 'TG Form 21';
  return `${forms} – Cdt ${data.cadet.surname.toUpperCase()} – ${data.activity.name}`;
}

function mailto(): string {
  const body = [
    'Hello,',
    '',
    `Please find attached the completed ${data.conditions.length ? `TG Form 21 and ${data.conditions.length} TG Form 23(s)` : 'TG Form 21'} for ${data.cadet.rank} ${data.cadet.surname.toUpperCase()}, for ${data.activity.name} (${ukDate(data.activity.dateFrom)} – ${ukDate(data.activity.dateTo)}).`,
    '',
    'Thank you',
  ].join('\n');
  return `mailto:${CONFIG.inbox}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(body)}`;
}

function canShareFiles(): boolean {
  try {
    const probe = new File([new Uint8Array(1)], 'probe.pdf', { type: 'application/pdf' });
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

async function sharePdf(): Promise<void> {
  if (!pdfBytes) return;
  const file = new File([pdfBytes as BlobPart], filename(), { type: 'application/pdf' });
  try {
    await navigator.share({ files: [file], title: subject(), text: `Please send to ${CONFIG.inbox}` });
  } catch (err) {
    if ((err as DOMException).name !== 'AbortError') console.error(err);
  }
}

function finish(): void {
  clearSignature();
  discardPdf();
  data = emptyForm();
  signatureName = '';
  agreed = false;
  hasConditions = '';
  // Reload without the step hash so all in-memory state is gone. The activity link is not personal data.
  history.replaceState(null, '', location.pathname + location.search);
  location.reload();
}

// ---------------------------------------------------------------------------

history.replaceState({ step: 0 }, '', location.pathname + location.search + '#start');
render(false);
// Start loading the PDF engine straight away, in the background.
loadEngine().catch(() => undefined);

// Exposed for debugging in development only.
if (import.meta.env.DEV) Object.assign(window, { __state: () => ({ data, step, getPath }) });
