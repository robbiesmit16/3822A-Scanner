import { CONFIG } from '../config';
import { Activity, Condition, Contacts, Medical, Signature, ageOn, emptyForm } from '../model';

/** TG Form 22 "Activity Form – Staff" (v3.0): an adult member of staff's own activity form. */

export interface Staff {
  rank: string;
  surname: string;
  forenames: string;
  dob: string; // ISO
  gender: string;
  /** ATC / CCF Unit */
  unit: string;
  /** ATC Wing / CCF Area */
  wing: string;
  nationality: string;
  religion: string;
  religiousNeeds: string;
  serviceNumber: string;
  dietary: string;
}

export interface StaffForm {
  activity: Activity;
  staff: Staff;
  contacts: Contacts;
  medical: Medical;
  /** One TG Form 23 per condition, as for cadets. */
  conditions: Condition[];
  hasConditions: '' | 'yes' | 'no';
  signature: Signature | null;
}

export const TG22_VERSION = '3.0';

export function emptyStaffForm(): StaffForm {
  const base = emptyForm();
  return {
    activity: base.activity,
    staff: {
      rank: '',
      surname: '',
      forenames: '',
      dob: '',
      gender: '',
      unit: CONFIG.unit,
      wing: CONFIG.wing,
      nationality: 'British',
      religion: '',
      religiousNeeds: '',
      serviceNumber: '',
      dietary: '',
    },
    contacts: base.contacts,
    medical: base.medical,
    conditions: [],
    hasConditions: '',
    signature: null,
  };
}

/** Staff forms are for adults; under-18s are cadets and use TG Form 21. */
export function isAdult(dob: string, on: string): boolean {
  const age = ageOn(dob, on);
  return age !== null && age >= 18;
}
