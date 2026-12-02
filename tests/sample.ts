import { FormData, emptyForm } from '../src/model';

/** Obviously fictitious test data. */
export function sampleData(opts: { adult?: boolean; long?: boolean } = {}): FormData {
  const d = emptyForm();
  const long = (s: string, n: number) => (opts.long ? `${s} `.repeat(n).trim() : s);
  d.activity = { name: 'Annual Camp 2027', location: 'RAF Valley', dateFrom: '2027-07-10', dateTo: '2027-07-17' };
  d.cadet = {
    rank: 'Sgt',
    surname: 'Testington-Smythe',
    forenames: 'Alexandra Jane',
    dob: opts.adult ? '2008-01-15' : '2012-05-20',
    gender: 'Female',
    nationality: 'British',
    religion: 'None',
    religiousNeeds: long('None', 10),
    dietary: long('Vegetarian, no nuts', 6),
    dbsNumber: opts.adult ? '001234567890' : '',
  };
  d.contacts = {
    nokName: 'Pat Testington-Smythe',
    nokRelationship: 'Mother',
    homeAddress: long('1 Example Street\nDouglas\nIsle of Man\nIM1 1AA', 3),
    homePhone: '01624 000000',
    mobilePhone: '07624 000000',
    email: 'pat@example.com',
    altContact: long('Grandad: Chris Example\n07700 900000', 4),
  };
  d.medical = {
    practice: 'other',
    nhsNumber: '943 476 5919',
    surgery: 'Example Medical Centre',
    doctorName: 'Dr A Example',
    doctorAddress: long('2 Surgery Road\nDouglas\nIM2 2BB', 4),
    doctorPhone: '01624 111111',
  };
  d.fsm = { claim: true, niNumber: 'AB 12 34 56 C' };
  d.conditions = [
    {
      condition: 'Asthma',
      medications: [
        { name: 'Salbutamol inhaler (blue)', dosage: '2 puffs as needed', storage: 'Carried by cadet' },
        { name: 'Clenil Modulite (brown)', dosage: '2 puffs morning and evening', storage: 'Room temperature' },
      ],
      affectedRoutine: long('Not affected day to day.', 8),
      affectedStrenuous: long('Can become short of breath during long runs; uses reliever inhaler and recovers within ten minutes.', 4),
      soughtAdvice: 'yes',
      adviceDetails: long('GP confirmed fit to take part provided the inhaler is carried at all times.', 5),
      additionalInfo: long('Cold air can trigger symptoms.', 10),
    },
    {
      condition: 'Hay fever',
      medications: [{ name: 'Cetirizine', dosage: '10mg once daily', storage: 'Room temperature' }],
      affectedRoutine: 'Sneezing and itchy eyes in summer.',
      affectedStrenuous: 'As above.',
      soughtAdvice: 'no',
      adviceDetails: '',
      additionalInfo: '',
    },
  ];
  d.signature = {
    png: new Uint8Array(),
    name: opts.adult ? 'Alexandra Jane Testington-Smythe' : 'Pat Testington-Smythe',
    date: '2027-06-01',
  };
  return d;
}
