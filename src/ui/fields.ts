export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Read a dotted path such as "conditions.0.medications.1.name". */
export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

export function setPath(obj: unknown, path: string, value: unknown): void {
  const keys = path.split('.');
  const last = keys.pop()!;
  const target = keys.reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, obj as Record<string, unknown>);
  target[last] = value;
}

/**
 * dateparts: separate day / month / year boxes with a number keypad. Easier than a calendar
 * picker on a phone for dates years in the past, such as a date of birth.
 */
export type FieldType = 'text' | 'email' | 'tel' | 'date' | 'dateparts' | 'textarea' | 'radio' | 'checkbox' | 'select';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Field<D = any> {
  path: string;
  label: string;
  hint?: string;
  type?: FieldType;
  required?: boolean;
  maxlength?: number;
  rows?: number;
  autocomplete?: string;
  inputmode?: string;
  options?: { value: string; label: string; group?: string }[];
  datalist?: string[];
  width?: 'full' | 'half' | 'third' | 'quarter';
  uppercase?: boolean;
  readonly?: boolean;
  /** Phone keyboard capitalisation, e.g. 'words' for names. */
  autocapitalize?: 'off' | 'words' | 'sentences' | 'characters';
  /** UI-only value, not part of the form data. */
  ui?: boolean;
  /** Hide (and skip validation) when this returns false. */
  show?: (d: D) => boolean;
  /** Return an error message, or null if valid. Only called for non-empty values. */
  validate?: (value: string, d: D) => string | null;
}

export function visible<D>(f: Field<D>, d: D): boolean {
  return f.show ? f.show(d) : true;
}

export function fieldId(path: string): string {
  return `f-${path.replace(/\./g, '-')}`;
}

export function renderField<D>(f: Field<D>, d: D, error?: string): string {
  if (!visible(f, d)) return '';
  const id = fieldId(f.path);
  const value = getPath(d, f.path);
  const type = f.type ?? 'text';
  const hintId = f.hint ? `${id}-hint` : '';
  const errId = error ? `${id}-error` : '';
  const describedBy = [hintId, errId].filter(Boolean).join(' ');
  const aria = `${describedBy ? ` aria-describedby="${describedBy}"` : ''}${error ? ' aria-invalid="true"' : ''}`;
  const common = `id="${id}" name="${esc(f.path)}" data-path="${esc(f.path)}"${f.ui ? ' data-ui' : ''}${aria}${f.required ? ' required' : ''}${
    f.readonly ? ' readonly' : ''
  }`;
  const label = `${esc(f.label)}${f.required ? '' : ' <span class="optional">(optional)</span>'}`;
  const hint = f.hint ? `<p class="hint" id="${hintId}">${esc(f.hint)}</p>` : '';
  const err = error ? `<p class="error-message" id="${errId}"><span class="visually-hidden">Error:</span> ${esc(error)}</p>` : '';
  const cls = `field field-${f.width ?? 'full'}${error ? ' field-error' : ''}`;

  if (type === 'radio') {
    const opts = (f.options ?? [])
      .map(
        (o, i, all) =>
          `${o.group && o.group !== all[i - 1]?.group ? `<p class="radio-group">${esc(o.group)}</p>` : ''}<label class="radio"><input type="radio" ${i === 0 ? `id="${id}"` : ''} name="${esc(f.path)}" data-path="${esc(
          f.path,
        )}" value="${esc(o.value)}"${value === o.value ? ' checked' : ''}${aria}> <span>${esc(o.label)}</span></label>`,
      )
      .join('');
    return `<fieldset class="${cls}"><legend>${label}</legend>${hint}${err}<div class="radios${(f.options ?? []).length <= 2 ? ' radios-inline' : ''}">${opts}</div></fieldset>`;
  }

  if (type === 'select') {
    let group: string | undefined;
    let opts = `<option value="">Select…</option>`;
    for (const o of f.options ?? []) {
      if (o.group !== group) {
        opts += `${group ? '</optgroup>' : ''}${o.group ? `<optgroup label="${esc(o.group)}">` : ''}`;
        group = o.group;
      }
      opts += `<option value="${esc(o.value)}"${value === o.value ? ' selected' : ''}>${esc(o.label)}</option>`;
    }
    if (group) opts += '</optgroup>';
    return `<div class="${cls}"><label for="${id}">${label}</label>${hint}${err}<select ${common}>${opts}</select></div>`;
  }

  if (type === 'dateparts') {
    const [y = '', m = '', d = ''] = String(value ?? '').split('-');
    const part = (p: 'day' | 'month' | 'year', v: string, partLabel: string, size: number) =>
      `<div class="date-part date-part-${p}"><label for="${p === 'day' ? id : `${id}-${p}`}">${partLabel}</label>
        <input type="text" id="${p === 'day' ? id : `${id}-${p}`}" data-path="${esc(f.path)}" data-datepart="${p}" inputmode="numeric"
        pattern="[0-9]*" maxlength="${size}" autocomplete="off" enterkeyhint="next" value="${esc(v.replace(/^0(?=\d)/, ''))}"${aria}></div>`;
    const dateHint = `<p class="hint" id="${hintId || `${id}-hint`}">${esc(f.hint ?? 'For example, 27 3 2012')}</p>`;
    return `<fieldset class="${cls}"><legend>${label}</legend>${dateHint}${err}<div class="date-parts">${part('day', d, 'Day', 2)}${part(
      'month',
      m,
      'Month',
      2,
    )}${part('year', y, 'Year', 4)}</div></fieldset>`;
  }

  if (type === 'checkbox') {
    return `<div class="${cls}">${err}<label class="checkbox"><input type="checkbox" ${common}${value ? ' checked' : ''}> <span>${esc(
      f.label,
    )}</span></label>${hint}</div>`;
  }

  const ml = f.maxlength ? ` maxlength="${f.maxlength}"` : '';
  const ac = ` autocomplete="${esc(f.autocomplete ?? 'off')}"`;
  const im = `${f.inputmode ? ` inputmode="${esc(f.inputmode)}"` : ''}${
    f.autocapitalize || f.uppercase ? ` autocapitalize="${f.autocapitalize ?? 'characters'}"` : ''
  }${type === 'textarea' ? '' : ' enterkeyhint="next"'}`;
  const upper = f.uppercase ? ' class="uppercase"' : '';
  const counter = f.maxlength && type === 'textarea' ? `<p class="counter" data-counter-for="${id}"></p>` : '';

  let control: string;
  if (type === 'textarea') {
    control = `<textarea ${common}${ml}${ac}${im} rows="${f.rows ?? 3}">${esc(value)}</textarea>`;
  } else {
    const list = f.datalist ? ` list="${id}-list"` : '';
    const dl = f.datalist ? `<datalist id="${id}-list">${f.datalist.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
    control = `<input type="${type}" ${common}${ml}${ac}${im}${list}${upper} value="${esc(value)}" spellcheck="${
      type === 'text' ? 'true' : 'false'
    }">${dl}`;
  }
  return `<div class="${cls}"><label for="${id}">${label}</label>${hint}${err}${control}${counter}</div>`;
}

/** Validate a set of fields; returns path → message. */
export function validateFields<D>(fields: Field<D>[], d: D): Map<string, string> {
  const errors = new Map<string, string>();
  for (const f of fields) {
    if (!visible(f, d) || f.readonly) continue;
    const raw = getPath(d, f.path);
    const value = typeof raw === 'string' ? raw.trim() : raw;
    if (f.type === 'checkbox') {
      if (f.required && !value) errors.set(f.path, f.hint ? `${f.label}` : `You must tick “${f.label}”`);
      continue;
    }
    if (value === '' || value == null) {
      if (f.required) {
        errors.set(f.path, f.type === 'radio' || f.type === 'select' ? `Select an answer for “${f.label}”` : `Enter ${lowerFirst(f.label)}`);
      }
      continue;
    }
    const msg = f.validate?.(String(value), d);
    if (msg) errors.set(f.path, msg);
  }
  return errors;
}

function lowerFirst(s: string): string {
  // Keep acronyms (NHS, DBS) intact.
  return /^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

export function errorSummary(errors: Map<string, string>): string {
  if (!errors.size) return '';
  const items = [...errors].map(([path, msg]) => `<li><a href="#${fieldId(path)}">${esc(msg)}</a></li>`).join('');
  return `<div class="error-summary" role="alert" tabindex="-1"><h2>There is a problem</h2><ul>${items}</ul></div>`;
}
