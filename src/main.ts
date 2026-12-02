import './styles.css';
import { Pack, startEngine } from './app/engine';
import { CONFIG } from './config';
import { r3822Pack } from './packs/r3822';
import { tg21Pack } from './packs/tg21';
import { esc } from './ui/fields';

/**
 * Picks the form set from the link:
 *   ?form=tg21  (or old links with only activity details)  TG Form 21 + TG Form 23s
 *   ?form=3822a                                            RAFAC Form 3822A (+ 3822H if needed)
 *   ?form=3822h                                            RAFAC Form 3822H only
 * With nothing in the link, the parent chooses.
 */
const app = document.getElementById('app')!;
const q = new URLSearchParams(location.search);
const form = (q.get('form') ?? (q.has('activity') ? 'tg21' : '')).toLowerCase();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const packs: Record<string, () => Pack<any, any>> = {
  tg21: tg21Pack,
  '3822a': () => r3822Pack('joining'),
  '3822h': () => r3822Pack('health'),
};

const sub = document.querySelector('.site-sub');
if (packs[form]) {
  const pack = packs[form]();
  if (sub) sub.textContent = form === 'tg21' ? 'Activity consent & health forms' : pack.name;
  startEngine(pack, app);
} else {
  if (sub) sub.textContent = 'Forms';
  const link = (f: string) => `?${new URLSearchParams({ form: f })}`;
  app.innerHTML = `
    <h1 tabindex="-1">Which form do you need?</h1>
    <p class="lead">Fill in and sign ${esc(CONFIG.squadronName)} forms on your phone or computer. You’ll get a PDF to email to
    the squadron.</p>
    <ul class="choices">
      <li><a class="choice" href="${link('3822a')}"><strong>Joining the squadron</strong>
        RAFAC Form 3822A Consent Certificate, plus the 3822H Health Declaration if your child has any medical conditions,
        special educational needs, allergies or dietary requirements.</a></li>
      <li><a class="choice" href="${link('3822h')}"><strong>Update a health declaration</strong>
        RAFAC Form 3822H on its own: for a new or changed medical condition, allergy or dietary need.</a></li>
      <li><a class="choice" href="${link('tg21')}"><strong>Consent for an activity</strong>
        TG Form 21 Activity Consent, plus a TG Form 23 Health Declaration for each medical condition. If the squadron sent you a
        link for the activity, use that instead.</a></li>
    </ul>
    `;
}
