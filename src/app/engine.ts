import { CONFIG } from '../config';
import { Signature, todayIso, ukDate } from '../model';
import { Field, errorSummary, esc, renderField, setPath, validateFields } from '../ui/fields';
import { SignatureField } from '../ui/signature';

/**
 * Generic step-by-step form engine. A "pack" (TG 21/23, or 3822A/H) supplies its own
 * questions, signers, summary and PDF builder; the engine handles navigation, validation,
 * signatures, review, PDF creation and sending.
 *
 * All state lives in memory only. Nothing is written to storage or sent anywhere.
 */

/** parent / cadet for cadet forms; staff for the staff member filling in their own form. */
export type SignerId = 'parent' | 'cadet' | 'staff';

export interface SignerSpec {
  id: SignerId;
  /** e.g. "Parent or guardian" */
  heading: string;
  /** Explains why this person signs. */
  notice: string;
  /** Declaration text (HTML) this person is agreeing to. */
  declaration: string;
}

export interface StepDef<D> {
  id: string;
  title: string;
  /** Skip the step when this returns false. */
  show?: (d: D) => boolean;
  /** Body HTML. Use ctx.fields() to render fields. */
  render: (ctx: RenderCtx<D>) => string;
  /** Fields validated when continuing. */
  fields?: (d: D) => Field[];
  /** Extra cross-field checks (path → message). */
  validate?: (d: D) => Map<string, string>;
  /** Button label instead of "Continue". */
  next?: string;
}

export interface RenderCtx<D> {
  data: D;
  fields: (list: Field[]) => string;
  errors: Map<string, string>;
  locked: boolean;
}

export interface Pack<D, A> {
  id: string;
  /** Short name for headings, e.g. "Activity consent". */
  name: string;
  steps: StepDef<D>[];
  empty: () => D;
  /** Read URL parameters (e.g. locked activity details). Returns whether details are locked. */
  init?: (d: D, params: URLSearchParams) => boolean;
  /** Called after a field changes, e.g. to add a first repeating item. */
  /** Return true to redraw the step even if the same questions are shown (e.g. it filled in answers). */
  onChange?: (d: D, path: string) => boolean | void;
  /** Custom button actions (data-action="pack:<name>"), returning an element id to focus. */
  actions?: Record<string, (d: D, index: number) => string | void>;
  signers: (d: D, today: string) => SignerSpec[];
  summary: (d: D, change: (stepId: string) => string) => string;
  loadAssets: (base: string) => Promise<A>;
  build: (d: D, sigs: Partial<Record<SignerId, Signature>>, assets: A) => Promise<Uint8Array>;
  filename: (d: D) => string;
  subject: (d: D) => string;
  mailBody: (d: D) => string;
  /** e.g. "TG Form 21 and 1 × TG Form 23" */
  describe: (d: D) => string;
  hasData: (d: D) => boolean;
}

interface SignerUi {
  agreed: boolean;
  forename: string;
  surname: string;
}

export function startEngine<D, A>(pack: Pack<D, A>, app: HTMLElement): void {
  let data = pack.empty();
  const locked = pack.init?.(data, new URLSearchParams(location.search)) ?? false;

  const SIGN = 'sign';
  const REVIEW = 'review';
  const SEND = 'send';
  const allSteps = (): StepDef<D>[] => [
    ...pack.steps,
    { id: SIGN, title: 'Declaration & signature', render: () => renderSign() },
    { id: REVIEW, title: 'Check your answers', render: () => renderReview(), next: 'Create PDF' },
    { id: SEND, title: 'Send to the squadron', render: () => renderSend() },
  ];
  const steps = (): StepDef<D>[] => allSteps().filter((s) => !s.show || s.show(data));
  const indexOf = (id: string) => steps().findIndex((s) => s.id === id);

  let stepId = steps()[0].id;
  let errors = new Map<string, string>();
  let returnToReview = false;
  let resignNotice = false;
  const sigs: Partial<Record<SignerId, Signature>> = {};
  const sigUi: Record<SignerId, SignerUi> = {
    parent: { agreed: false, forename: '', surname: '' },
    cadet: { agreed: false, forename: '', surname: '' },
    staff: { agreed: false, forename: '', surname: '' },
  };
  const previews: Partial<Record<SignerId, string>> = {};
  const pads: Partial<Record<SignerId, SignatureField>> = {};
  let pdfUrl: string | null = null;
  let pdfBytes: Uint8Array | null = null;

  // ---------------------------------------------------------------------------
  // PDF engine: loaded as soon as the page opens and kept in memory, so a site update
  // (which renames code files) or lost signal can't stop a parent finishing.
  // ---------------------------------------------------------------------------
  let assets: Promise<A> | null = null;
  const loadAssets = (): Promise<A> => {
    if (!assets) {
      assets = pack.loadAssets(import.meta.env.BASE_URL);
      assets.catch(() => {
        assets = null;
      });
    }
    return assets;
  };

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  const view = () => ({ ...data, sig: sigUi }) as unknown as D;

  const fields = (list: Field[]) =>
    `<div class="grid">${list.map((f) => renderField(f, view() as never, errors.get(f.path))).join('')}</div>`;

  function nav(def: StepDef<D>): string {
    const first = indexOf(def.id) === 0;
    const back = first ? '' : `<button type="button" class="button button-secondary" data-action="back">Back</button>`;
    const label = def.next ?? (returnToReview && def.id !== SIGN ? 'Save and return to summary' : 'Continue');
    const next = def.id === SEND ? '' : `<button type="submit" class="button">${esc(label)}</button>`;
    return `<div class="nav">${next}${back}</div>`;
  }

  function render(focusHeading = true): void {
    Object.values(pads).forEach((p) => p?.destroy());
    for (const k of Object.keys(pads) as SignerId[]) delete pads[k];
    const list = steps();
    const i = Math.max(0, list.findIndex((s) => s.id === stepId));
    const def = list[i];
    const body = def.render({ data, fields, errors, locked });
    app.innerHTML = `<p class="progress"><span>Step ${i + 1} of ${list.length}</span><progress max="${list.length}" value="${
      i + 1
    }" aria-hidden="true"></progress></p>${errorSummary(errors)}<form novalidate data-step="${esc(
      def.id,
    )}">${body}${nav(def)}</form>`;
    if (def.id === SIGN) {
      app.querySelectorAll<HTMLCanvasElement>('canvas[data-signer]').forEach((c) => {
        pads[c.dataset.signer as SignerId] = new SignatureField(c, () => undefined);
      });
    }
    updateCounters();
    if (errors.size) (app.querySelector('.error-summary') as HTMLElement | null)?.focus();
    else if (focusHeading) (app.querySelector('h1') as HTMLElement | null)?.focus();
  }

  function renderSign(): string {
    const today = todayIso();
    const signers = pack.signers(data, today);
    const sections = signers
      .map((s) => {
        const sigErr = errors.get(`sig.${s.id}.pad`);
        const preview = sigs[s.id] && previews[s.id];
        return `
        <section class="signer" aria-labelledby="signer-${s.id}">
          <h2 id="signer-${s.id}">${esc(s.heading)}</h2>
          <p class="notice">${s.notice}</p>
          <div class="declaration">${s.declaration}</div>
          ${fields([
            { path: `sig.${s.id}.agreed`, label: 'I have read and agree to the declaration above', type: 'checkbox', required: true, ui: true },
            { path: `sig.${s.id}.forename`, label: 'Forename', required: true, maxlength: 30, width: 'half', ui: true, autocomplete: s.id === 'cadet' ? 'off' : 'given-name', autocapitalize: 'words' },
            { path: `sig.${s.id}.surname`, label: 'Surname', required: true, maxlength: 30, width: 'half', ui: true, autocomplete: s.id === 'cadet' ? 'off' : 'family-name', autocapitalize: 'words' },
          ])}
          <div class="field${sigErr ? ' field-error' : ''}" id="f-sig-${s.id}-pad">
            <p class="label">Signature</p>
            <p class="hint">Sign with your finger, or a mouse or trackpad.</p>
            ${sigErr ? `<p class="error-message"><span class="visually-hidden">Error:</span> ${esc(sigErr)}</p>` : ''}
            ${
              preview
                ? `<div class="signature-preview"><img src="${previews[s.id]}" alt="Signature"></div>
                   <button type="button" class="button button-secondary" data-action="resign" data-signer="${s.id}">Sign again</button>`
                : `<div class="signature-box"><canvas data-signer="${s.id}" id="signature-canvas-${s.id}" aria-label="Signature area"></canvas><span class="signature-line" aria-hidden="true">✕</span></div>
                   <button type="button" class="button button-secondary" data-action="clear-signature" data-signer="${s.id}">Clear signature</button>`
            }
          </div>
        </section>`;
      })
      .join('');
    return `
      <h1 tabindex="-1">Declaration &amp; signature</h1>
      ${resignNotice ? '<p class="notice notice-warning">You changed some answers after signing, so please read the declaration and sign again.</p>' : ''}
      ${signers.length > 1 ? '<p class="notice"><strong>Two people need to sign</strong>: a parent or guardian, and the cadet. Pass the device to the cadet when you get to their part.</p>' : ''}
      ${sections}
      <p>Date of signature: <strong>${ukDate(today)}</strong></p>`;
  }

  function renderReview(): string {
    const change = (id: string) => `<a href="#" data-goto="${esc(id)}">Change<span class="visually-hidden"> ${esc(id)}</span></a>`;
    const signers = pack.signers(data, todayIso());
    const signed = signers
      .map((s) => {
        const sig = sigs[s.id];
        if (!sig) return '';
        return `<div class="summary-row"><dt>${esc(s.heading)}</dt><dd>${esc(sig.name)}, ${ukDate(sig.date)}${
          previews[s.id] ? `<div class="signature-preview"><img src="${previews[s.id]}" alt="Signature of ${esc(sig.name)}"></div>` : ''
        }</dd></div>`;
      })
      .join('');
    return `
      <h1 tabindex="-1">Check your answers</h1>
      ${pack.summary(data, change)}
      <h2>Signatures ${change(SIGN)}</h2>
      <dl class="summary">${signed}</dl>`;
  }

  function renderSend(): string {
    const share = canShareFiles()
      ? `<li><button type="button" class="button" data-action="share">Share PDF to your email app</button>
          <p class="hint">Choose your email app, then send it to <strong>${esc(CONFIG.inbox)}</strong>. The address is copied for
          you to paste into “To”.</p>
          <p id="share-message" role="status" tabindex="-1" hidden></p></li>`
      : '';
    return `
      <h1 tabindex="-1">Send the form to the squadron</h1>
      <div class="panel panel-success"><p>Your PDF is ready: <strong>${esc(pack.filename(data))}</strong> (${esc(pack.describe(data))}).</p></div>
      <ol class="send-steps">
        ${share}
        <li><a class="button${share ? ' button-secondary' : ''}" href="${pdfUrl}" download="${esc(pack.filename(data))}" data-action="download">Download the PDF</a>
          <p class="hint">Open it to check it looks right.</p></li>
        <li><a class="button button-secondary" href="${mailto()}">Open a new email to the squadron</a>
          <p class="hint">The address and subject are filled in. Then <strong>attach the PDF you downloaded</strong> (tap the
          paperclip and look in Downloads) and send. If the button doesn’t work,
          email <strong>${esc(CONFIG.inbox)}</strong>
          <button type="button" class="link-button" data-action="copy-address">copy address</button>.</p></li>
      </ol>
      <div class="panel">
        <h2>When you’ve sent it</h2>
        <p>Clear the form so nobody else using this device can see it. Also consider deleting the downloaded PDF from
        your downloads folder once the email has gone.</p>
        <button type="button" class="button button-warning" data-action="finish">Clear everything and finish</button>
      </div>`;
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
    const path = el.dataset.path;
    if (!path) return;
    const value = el.type === 'checkbox' ? el.checked : el.value;
    if (el.hasAttribute('data-ui')) {
      setPath({ sig: sigUi }, path, value);
      return;
    }
    if (el.type === 'radio' || el.type === 'checkbox') return; // handled on change
    if (el.dataset.datepart) {
      // Day / month / year boxes are stored together as yyyy-mm-dd (partial while typing).
      const box = (p: string) => (app.querySelector<HTMLInputElement>(`[data-path="${path}"][data-datepart="${p}"]`)?.value ?? '').trim();
      const pad = (v: string) => (v.length === 1 ? `0${v}` : v);
      const [d, m, y] = [box('day'), box('month'), box('year')];
      setPath(data, path, d || m || y ? `${y}-${pad(m)}-${pad(d)}` : '');
      // Move on to the next box once this one is full.
      if (el.value.length >= el.maxLength && el.dataset.datepart !== 'year') {
        (el.closest('.date-part')?.nextElementSibling?.querySelector('input') as HTMLInputElement | null)?.focus();
      }
      invalidateSignatures();
      return;
    }
    setPath(data, path, value);
    invalidateSignatures();
    updateCounters();
  });

  app.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const path = el.dataset.path;
    if (!path || el.hasAttribute('data-ui')) return;
    if (el.type === 'radio' || el.type === 'checkbox' || el.tagName === 'SELECT') {
      setPath(data, path, el.type === 'checkbox' ? el.checked : el.value);
      invalidateSignatures();
    }
    const filled = pack.onChange?.(data, path) === true;
    // Only redraw when the answer changes which questions are shown, fills in answers, or
    // clears an error. Redrawing on every answer makes the page jump and closes the keyboard.
    const hadError = errors.delete(path);
    if (!hadError && !filled && sameQuestions()) return;
    // Wait for focus to move (e.g. the parent tapped the next box), then keep it there.
    setTimeout(() => {
      const active = document.activeElement as HTMLElement | null;
      const id = active && app.contains(active) && active.id ? active.id : el.id;
      render(false);
      document.getElementById(id)?.focus({ preventScroll: true });
    }, 0);
  });

  /** True if the current step would show the same questions as are on screen now. */
  function sameQuestions(): boolean {
    const def = steps().find((s) => s.id === stepId);
    if (!def) return true;
    const html = def.render({ data, fields, errors, locked });
    const next = [...html.matchAll(/data-path="([^"]+)"/g)].map((m) => m[1]);
    const now = [...app.querySelectorAll<HTMLElement>('form [data-path]')].map((x) => x.dataset.path!);
    const pack_ = pack.actions ? [...html.matchAll(/data-action="(pack:[^"]+)"/g)].length : 0;
    const packNow = app.querySelectorAll('form [data-action^="pack:"]').length;
    return pack_ === packNow && next.length === now.length && next.every((p, i) => p === now[i]);
  }

  app.addEventListener('click', async (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action],[data-goto]');
    if (!target) return;
    if (target.dataset.goto) {
      e.preventDefault();
      returnToReview = true;
      goTo(target.dataset.goto);
      return;
    }
    const action = target.dataset.action!;
    const signer = target.dataset.signer as SignerId | undefined;
    if (action.startsWith('pack:')) {
      const fn = pack.actions?.[action.slice(5)];
      if (!fn) return;
      const focus = fn(data, Number(target.dataset.index));
      invalidateSignatures();
      errors.clear();
      render(false);
      if (focus) document.getElementById(focus)?.focus();
      return;
    }
    switch (action) {
      case 'back':
        history.back();
        break;
      case 'clear-signature':
        if (signer) pads[signer]?.clear();
        break;
      case 'resign':
        if (signer) clearSignature(signer);
        discardPdf();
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
    const id = stepId;
    errors = validateStep(id);
    if (id === SIGN && !errors.size) await captureSignatures();
    if (id === REVIEW) {
      // Re-check every step in case something was skipped or changed.
      for (const s of steps()) {
        if (s.id === REVIEW || s.id === SEND) break;
        const stepErrors = validateStep(s.id);
        const unsigned = s.id === SIGN && pack.signers(data, todayIso()).some((x) => !sigs[x.id]);
        if (stepErrors.size || unsigned) {
          returnToReview = true;
          goTo(s.id);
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
    if (id === REVIEW) {
      await generate();
      if (pdfUrl) goTo(SEND);
      return;
    }
    if (returnToReview && id !== SIGN) {
      // Editing from the summary: go straight back, via the signature step if the change voided a signature.
      const needsSigning = pack.signers(data, todayIso()).some((x) => !sigs[x.id]);
      goTo(needsSigning ? SIGN : REVIEW);
      return;
    }
    const list = steps();
    goTo(list[list.findIndex((s) => s.id === id) + 1].id);
  });

  function validateStep(id: string): Map<string, string> {
    const def = steps().find((s) => s.id === id);
    if (!def) return new Map();
    if (id === SIGN) {
      const errs = new Map<string, string>();
      for (const s of pack.signers(data, todayIso())) {
        const ui = sigUi[s.id];
        if (!ui.agreed) errs.set(`sig.${s.id}.agreed`, `${s.heading}: you must agree to the declaration`);
        if (!ui.forename.trim()) errs.set(`sig.${s.id}.forename`, `${s.heading}: enter your forename`);
        if (!ui.surname.trim()) errs.set(`sig.${s.id}.surname`, `${s.heading}: enter your surname`);
      }
      return errs;
    }
    const errs = validateFields(def.fields?.(data) ?? [], data as never);
    def.validate?.(data).forEach((v, k) => errs.has(k) || errs.set(k, v));
    return errs;
  }

  async function captureSignatures(): Promise<void> {
    const today = todayIso();
    for (const s of pack.signers(data, today)) {
      const ui = sigUi[s.id];
      const png = (await pads[s.id]?.toPng()) ?? null;
      const name = `${ui.forename.trim()} ${ui.surname.trim()}`;
      if (png) {
        sigs[s.id] = { png, name, forename: ui.forename.trim(), surname: ui.surname.trim(), date: today };
        setPreview(s.id, png);
      } else if (sigs[s.id]) {
        Object.assign(sigs[s.id]!, { name, forename: ui.forename.trim(), surname: ui.surname.trim() });
      } else {
        errors.set(`sig.${s.id}.pad`, `${s.heading}: sign in the box`);
      }
    }
    if (!errors.size) resignNotice = false;
  }

  function goTo(id: string, push = true): void {
    if (id === SEND && !pdfUrl) id = REVIEW;
    if (indexOf(id) < 0) id = steps()[0].id;
    stepId = id;
    errors = new Map();
    if (push) history.pushState({ stepId }, '', `#${id}`);
    if (id === REVIEW || id === SEND) returnToReview = false;
    render();
    window.scrollTo(0, 0);
  }

  window.addEventListener('popstate', (e) => {
    goTo((e.state as { stepId?: string } | null)?.stepId ?? steps()[0].id, false);
  });

  window.addEventListener('beforeunload', (e) => {
    if (pack.hasData(data)) e.preventDefault();
  });

  // ---------------------------------------------------------------------------
  // Signatures + PDF
  // ---------------------------------------------------------------------------

  function setPreview(id: SignerId, png: Uint8Array): void {
    if (previews[id]) URL.revokeObjectURL(previews[id]!);
    previews[id] = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
  }

  function clearSignature(id: SignerId): void {
    sigs[id]?.png.fill(0);
    delete sigs[id];
    if (previews[id]) URL.revokeObjectURL(previews[id]!);
    delete previews[id];
  }

  /** Any change after signing means every signer must re-confirm the declaration. */
  function invalidateSignatures(): void {
    discardPdf();
    const had = Object.keys(sigs).length > 0;
    for (const id of Object.keys(sigs) as SignerId[]) clearSignature(id);
    if (had) {
      for (const ui of Object.values(sigUi)) ui.agreed = false;
      resignNotice = true;
    }
  }

  function discardPdf(): void {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = null;
    pdfBytes?.fill(0);
    pdfBytes = null;
  }

  async function generate(): Promise<void> {
    const button = app.querySelector<HTMLButtonElement>('button[type=submit]');
    if (button) {
      button.disabled = true;
      button.textContent = 'Creating PDF…';
    }
    try {
      const a = await loadAssets();
      discardPdf();
      const used = Object.fromEntries(pack.signers(data, todayIso()).map((s) => [s.id, sigs[s.id]]));
      pdfBytes = await pack.build(data, used, a);
      pdfUrl = URL.createObjectURL(new Blob([pdfBytes as BlobPart], { type: 'application/pdf' }));
    } catch (err) {
      console.error(err);
      const detail = err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 160) : String(err).slice(0, 160);
      const offline = navigator.onLine === false;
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

  function mailto(): string {
    return `mailto:${CONFIG.inbox}?subject=${encodeURIComponent(pack.subject(data))}&body=${encodeURIComponent(pack.mailBody(data))}`;
  }

  function canShareFiles(): boolean {
    // Samsung Internet says it can share PDFs, then silently does nothing (images work, PDFs
    // don't), so its users get the download + email route instead.
    if (/SamsungBrowser/i.test(navigator.userAgent)) return false;
    try {
      const probe = new File([new Uint8Array(1)], 'probe.pdf', { type: 'application/pdf' });
      return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  }

  async function sharePdf(): Promise<void> {
    if (!pdfBytes) return;
    const msg = app.querySelector<HTMLElement>('#share-message');
    const file = new File([pdfBytes as BlobPart], pack.filename(data), { type: 'application/pdf' });
    // Put the squadron address on the clipboard so it can be pasted into "To".
    // Not awaited: share() must be called straight away, while it still counts as the tap.
    const copied = navigator.clipboard?.writeText(CONFIG.inbox).then(
      () => true,
      () => false,
    );
    try {
      await navigator.share({ files: [file], title: pack.subject(data), text: `Please send to ${CONFIG.inbox}` });
      if (msg && (await copied)) {
        msg.className = 'notice';
        msg.textContent = `The squadron address (${CONFIG.inbox}) was copied, so you can paste it into “To”.`;
        msg.hidden = false;
      }
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return; // the parent closed the share menu
      console.error(err);
      if (msg) {
        msg.className = 'notice notice-warning';
        msg.textContent = 'Sharing didn’t work in this browser. Use “Download the PDF” below, then “Open a new email to the squadron” and attach it.';
        msg.hidden = false;
        msg.focus();
      }
    }
  }

  function finish(): void {
    for (const id of Object.keys(sigs) as SignerId[]) clearSignature(id);
    discardPdf();
    data = pack.empty();
    // Reload so all in-memory state is gone. The link parameters are not personal data.
    history.replaceState(null, '', location.pathname + location.search);
    location.reload();
  }

  history.replaceState({ stepId }, '', `${location.pathname}${location.search}#${stepId}`);
  render(false);
  loadAssets().catch(() => undefined);

  if (import.meta.env.DEV) Object.assign(window, { __state: () => ({ data, stepId, sigs }) });
}
