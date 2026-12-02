import './styles.css';

const form = document.getElementById('link-form') as HTMLFormElement;
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const error = document.getElementById('link-error')!;
const result = document.getElementById('link-result')!;
const output = document.getElementById('link-output')!;
const open = document.getElementById('link-open') as HTMLAnchorElement;
const copy = document.getElementById('link-copy') as HTMLButtonElement;

form.addEventListener('submit', (e) => {
  e.preventDefault();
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
  const url = new URL('./', location.href);
  url.search = new URLSearchParams({ activity, location: location_, from, to }).toString();
  output.textContent = url.toString();
  open.href = url.toString();
  copy.textContent = 'Copy link';
  result.hidden = false;
});

copy.addEventListener('click', async () => {
  await navigator.clipboard.writeText(output.textContent ?? '');
  copy.textContent = 'Copied';
});
