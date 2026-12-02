/**
 * Isle of Man GP practices, from the Department of Health and Social Care "GP Practice List"
 * dated 28.10.26 (linked from https://www.gov.im/categories/health-and-wellbeing/doctors).
 *
 * Used to pre-fill the doctor's details on TG Form 21. Parents can still edit everything, so
 * an out-of-date entry is a convenience problem, not a blocker — but please update this when a
 * new list is published. Doctors are the "Doctors" column only (not trainees or other staff).
 */
export interface GpPractice {
  id: string;
  name: string;
  /** Address lines, as on the list. */
  address: string[];
  phone: string;
  doctors: string[];
}

const RGP_DOCTORS = ['Dr W Cowie', 'Dr L Drew', 'Dr J Travers', 'Dr P Netelat', 'Dr J Corkill', 'Dr P McIntyre', 'Dr R Peacock'];
const LAXEY_DOCTORS = ['Dr K Christian', 'Dr S Chandra', 'Dr N Ardern', 'Dr V Neel', 'Dr I Duffus', 'Dr T Da Silva'];

export const GP_LIST_DATE = '28 October 2026';

export const GP_PRACTICES: GpPractice[] = [
  {
    id: 'ballasalla',
    name: 'Ballasalla Group Practice',
    address: ['Main Road', 'Ballasalla', 'IM9 2RQ'],
    phone: '01624 823243',
    doctors: ['Dr M Rankin', 'Dr R Greenslade', 'Dr B Idowu'],
  },
  {
    id: 'castletown',
    name: 'Castletown Medical Centre',
    address: ['Sandfield', 'Castletown', 'IM9 1EX'],
    phone: '01624 686939',
    doctors: ['Dr J Sharp', 'Dr J K Wilmot', 'Dr J Shenton', 'Dr S Saleem'],
  },
  {
    id: 'finch-hill',
    name: 'Finch Hill Health Centre',
    address: ['Level 2 Chester Street Car Park', 'Chester Street', 'Douglas', 'IM1 2PG'],
    phone: '01624 656050',
    doctors: ['Dr H Freer', 'Dr R Sayle'],
  },
  {
    id: 'hailwood',
    name: 'Hailwood Medical Practice',
    address: ['2 Hailwood Court', 'Governors Hill', 'Douglas', 'IM2 7EA'],
    phone: '01624 686949',
    doctors: ['Dr S Devaraj', 'Dr P Gray', 'Dr C Garvey'],
  },
  {
    id: 'jurby',
    name: 'Jurby Health Centre',
    // The list gives no postcode for Jurby.
    address: ['Jurby West Industrial Est', 'Jurby'],
    phone: '01624 813881',
    doctors: RGP_DOCTORS,
  },
  {
    id: 'kensington',
    name: 'Kensington Health Centre',
    address: ['Westmoreland Road', 'Douglas', 'IM1 4QA'],
    phone: '01624 642333',
    doctors: ['Dr D M Bull', 'Dr J Lunt', 'Dr O Flanagan', 'Dr S Mina-Corkill', 'Dr S Ramm', 'Dr A Osman', 'Dr A Neel'],
  },
  {
    id: 'laxey',
    name: 'Laxey Health Centre',
    address: ['New Road', 'Laxey', 'IM4 7BF'],
    phone: '01624 861350',
    doctors: LAXEY_DOCTORS,
  },
  {
    id: 'palatine',
    name: 'Palatine Group Practice',
    address: ['Strang Corner Field', 'Braddan', 'IM2 3TD'],
    phone: '01624 623931',
    doctors: ['Dr J Cretney', 'Dr A Peden', 'Dr S Rafique', 'Dr E Gresham', 'Dr D Kalloo', 'Dr J Chadwick', 'Dr K Srinivas'],
  },
  {
    id: 'peel',
    name: 'Peel Medical Centre',
    address: ['Albany Road', 'Peel', 'IM5 1HU'],
    phone: '01624 686968',
    doctors: ['Dr T Anand', 'Dr O Ellis', 'Dr O Babatunde', 'Dr H Jamieson', 'Dr A Elfara', 'Dr E Jordan', 'Dr S Jeffrey', 'Dr N Broadwell'],
  },
  {
    id: 'ramsey',
    name: 'Ramsey Group Practice',
    address: ['Bowring Road', 'Ramsey', 'IM8 3EY'],
    phone: '01624 813881',
    doctors: RGP_DOCTORS,
  },
  {
    id: 'snaefell',
    name: 'Snaefell Surgery',
    address: ['Cushag Road', 'Douglas', 'IM2 2BZ'],
    phone: '01624 686960',
    doctors: ['Dr C Waldrum'],
  },
  {
    id: 'southern',
    name: 'Southern Group Practice',
    address: ['Castletown Road', 'Port Erin', 'IM9 6BD'],
    phone: '01624 686979',
    doctors: ['Dr S Cowin', 'Dr E Woods', 'Dr R Scott', 'Dr M Mehboob', 'Dr V Cholakova'],
  },
  {
    id: 'village-walk',
    name: 'Village Walk Health Centre',
    address: ['1 The Village Walk', 'Onchan', 'IM3 4EA'],
    phone: '01624 656020',
    doctors: LAXEY_DOCTORS,
  },
];

/** Town shown after the name in the list, e.g. "Kensington Health Centre (Douglas)". */
export function practiceTown(p: GpPractice): string {
  const lines = p.address.filter((l) => !/^IM\d/i.test(l));
  return lines[lines.length - 1];
}
