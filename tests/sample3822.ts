import { R3822Data, emptyHealthCondition, emptyR3822 } from '../src/r3822/model';

/** Obviously fictitious test data for the 3822A/H. */
export function sample3822(opts: { mode?: 'joining' | 'health'; conditions?: number; age16?: boolean } = {}): R3822Data {
  const d = emptyR3822(opts.mode ?? 'joining');
  const c = d.cadet;
  c.fullName = 'Alexandra Jane Testington-Smythe';
  c.dob = opts.age16 ? '2010-03-01' : '2013-05-20';
  c.religion = 'None';
  c.gender = 'other';
  c.genderOther = 'Non-binary';
  c.pronoun = 'they';
  c.ethnicity = 'mixed_wa';
  c.externalAgency = 'no';
  c.address = { property: '1', street: 'Example Street', area: 'Onchan', town: 'Douglas', county: 'Isle of Man', country: 'Isle of Man', postcode: 'im1 1aa' };
  c.mobile = '07624 000001';
  c.home = '01624 000000';
  c.email1 = 'alex@example.com';
  c.email2 = '';
  c.youth.sas = true;
  c.otherOrg = 'St John Ambulance Badgers';
  d.nok = { ...d.nok, hasPR: 'yes', title: 'Mrs', fullName: 'Pat Testington-Smythe', relationship: 'Mother', sameAddress: true, mobile: '07624 000000', home: '01624 000000', email1: 'pat@example.com', email2: 'pat.work@example.com' };
  d.extra = {
    ...d.extra,
    include: 'yes',
    title: 'Mr',
    fullName: 'Chris Example',
    relationship: 'Grandfather',
    sameAddress: false,
    address: { property: 'Rose Cottage', street: 'Hill Road', area: '', town: 'Ramsey', county: 'Isle of Man', country: 'Isle of Man', postcode: 'IM8 1AB' },
    mobile: '07700 900000',
    home: '',
    email1: 'chris@example.com',
    email2: '',
  };
  for (const k of Object.keys(d.consents) as (keyof typeof d.consents)[]) d.consents[k] = 'yes';
  d.consents.fly4 = 'no';
  d.hasMedical = 'yes';
  d.additional = { schoolChoice: 'other', school: 'Example High School', heard: 'A friend who is a cadet told us about the squadron open evening.', reason: 'Interested in flying and wants to try gliding and shooting.' };
  const h = d.health;
  h.conditions.asthma = true;
  h.conditions.learning = true;
  h.ehc = 'yes';
  h.ehcCopy = 'yes';
  const n = opts.conditions ?? 2;
  const examples = [
    { name: 'Asthma', severity: 'mild', soughtAdvice: 'yes', routine: 'Not affected day to day.', strenuous: 'Can become short of breath on long runs; uses reliever inhaler and recovers within ten minutes.', control: 'Yes, with the blue inhaler which is carried at all times.', medName: 'Salbutamol inhaler (blue)', medDosage: '2 puffs as needed', medStorage: 'Carried by cadet' },
    { name: 'Dyslexia', severity: 'moderate', soughtAdvice: 'no', routine: 'Needs extra time to read written instructions.', strenuous: 'Not affected.', control: 'Yes.', medName: '', medDosage: '', medStorage: '' },
    { name: 'Previous broken wrist (2024)', severity: 'mild', soughtAdvice: 'yes', routine: 'Fully healed.', strenuous: 'Occasional ache after press-ups.', control: 'Yes.', medName: '', medDosage: '', medStorage: '' },
  ] as const;
  h.details = Array.from({ length: n }, (_, i) => ({ ...emptyHealthCondition(), ...examples[i % examples.length] }));
  h.allergies.nut = { has: true, auto: 'yes', severity: 'severe' };
  h.allergies.hayfever = { has: true, auto: 'no', severity: 'mild' };
  h.allergies.other = { has: true, auto: 'no', severity: 'moderate' };
  h.allergyOther = 'Plasters (adhesive) – skin rash';
  h.diet.vegetarian = true;
  h.diet.other = true;
  h.dietOther = 'No mushrooms';
  return d;
}
