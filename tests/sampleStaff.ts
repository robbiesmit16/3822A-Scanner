import { Condition } from '../src/model';
import { StaffForm, emptyStaffForm } from '../src/tg22/model';

/** Obviously fictitious staff test data. */
export function sampleStaff(opts: { conditions?: number; long?: boolean } = {}): StaffForm {
  const d = emptyStaffForm();
  d.activity = { name: 'Annual Camp 2027', location: 'RAF Valley', dateFrom: '2027-07-10', dateTo: '2027-07-17' };
  Object.assign(d.staff, {
    rank: 'Fg Off',
    surname: 'Example',
    forenames: 'Morgan Lee',
    dob: '1985-03-14',
    gender: 'Female',
    religion: 'None',
    religiousNeeds: 'None',
    serviceNumber: '30123456',
    dietary: opts.long ? 'Vegetarian; lactose intolerant; no shellfish; prefers no spicy food where possible' : 'Vegetarian',
  });
  d.contacts = {
    nokName: 'Sam Example',
    nokRelationship: 'Spouse',
    homeAddress: '1 Example Street\nDouglas\nIM1 1AA',
    homePhone: '01624 000000',
    mobilePhone: '07624 000000',
    email: 'sam@example.com',
    altContact: opts.long ? 'Pat Example (sister) 07624 111111, available evenings and weekends' : '',
  };
  d.medical = {
    practice: 'finch-hill',
    nhsNumber: '943 476 5919',
    surgery: 'Finch Hill Health Centre',
    doctorName: 'Dr H Freer',
    doctorAddress: 'Level 2 Chester Street Car Park\nChester Street\nDouglas\nIM1 2PG',
    doctorPhone: '01624 656050',
  };
  const condition = (i: number): Condition => ({
    condition: ['Asthma', 'Previous knee injury', 'Hay fever'][i % 3],
    medications: [{ name: 'Salbutamol inhaler', dosage: '2 puffs as needed', storage: 'Carried' }],
    affectedRoutine: 'Not affected.',
    affectedStrenuous: 'May need inhaler before exercise.',
    soughtAdvice: 'no',
    adviceDetails: '',
    additionalInfo: '',
  });
  d.conditions = Array.from({ length: opts.conditions ?? 0 }, (_, i) => condition(i));
  d.hasConditions = d.conditions.length ? 'yes' : 'no';
  d.signature = { png: new Uint8Array(), name: 'Morgan Example', forename: 'Morgan', surname: 'Example', date: '2026-12-03' };
  return d;
}
