import './styles.css';

const form = document.getElementById('link-form') as HTMLFormElement;
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const error = document.getElementById('link-error')!;
const result = document.getElementById('link-result')!;
const output = document.getElementById('link-output')!;
const open = document.getElementById('link-open') as HTMLAnchorElement;
const copy = document.getElementById('link-copy') as HTMLButtonElement;

const activityFields = document.getElementById('activity-fields')!;
const chosen = () => (form.querySelector('input[name=form]:checked') as HTMLInputElement).value;
/** Activity forms (cadet TG 21, staff TG 22) carry the activity details in the link. */
const withActivity = () => chosen() === 'tg21' || chosen() === 'tg22';
form.addEventListener('change', () => {
  activityFields.hidden = !withActivity();
  result.hidden = true;
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!withActivity()) {
    error.hidden = true;
    showLink(new URLSearchParams({ form: chosen() }));
    return;
  }
  const activity = $('activity').value.trim();
  const location_ = $('location').value.trim();
  const from = $('from').value;
  const to = $('to').value;
  let msg = '';
  if (!activity || !location_ || !from || !to) msg = 'Fill in all four fields.';
  else if (to < from) msg = 'The end date must be on or after the start date.';
  error.hidden = !msg;
  error.textContent = msg;
  if (msg) {
    result.hidden = true;
    return;
  }
  showLink(new URLSearchParams({ form: chosen(), activity, location: location_, from, to }));
});

function showLink(params: URLSearchParams): void {
  const url = new URL('./', location.href);
  url.search = params.toString();
  output.textContent = url.toString();
  open.href = url.toString();
  copy.textContent = 'Copy link';
  result.hidden = false;
}

copy.addEventListener('click', async () => {
  await navigator.clipboard.writeText(output.textContent ?? '');
  copy.textContent = 'Copied';
});
