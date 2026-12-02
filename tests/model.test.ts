import { describe, expect, it } from 'vitest';
import { NI_PATTERN, ageOn, cadetSignsOwnForm, dateBoxes, dbsRequired, normaliseNi, submissionFilename, ukDate, validNhsNumber } from '../src/model';
import { sampleData } from './sample';

describe('ages', () => {
  it('counts whole years, turning over on the birthday', () => {
    expect(ageOn('2008-06-15', '2026-06-14')).toBe(17);
    expect(ageOn('2008-06-15', '2026-06-15')).toBe(18);
  });
  it('picks the signer by age on the date of signature', () => {
    expect(cadetSignsOwnForm('2008-06-15', '2026-06-14')).toBe(false);
    expect(cadetSignsOwnForm('2008-06-15', '2026-06-15')).toBe(true);
  });
  it('needs a DBS number if 18 on or before the last day of the activity', () => {
    expect(dbsRequired('2009-07-17', '2027-07-16')).toBe(false);
    expect(dbsRequired('2009-07-17', '2027-07-17')).toBe(true);
  });
});

describe('formatting', () => {
  it('formats UK dates and form date boxes', () => {
    expect(ukDate('2027-07-05')).toBe('05/07/2027');
    expect(dateBoxes('2027-07-05')).toEqual(['05', '07', '27']);
    expect(ukDate('')).toBe('');
  });
  it('builds a safe filename', () => {
    const d = sampleData();
    d.cadet.surname = "O'Brien/../x";
    expect(submissionFilename(d)).toBe('TG21_OBRIENX_Annual-Camp-2027_2027-07-10.pdf');
  });
});

describe('validation', () => {
  it('checks NHS number check digits', () => {
    expect(validNhsNumber('943 476 5919')).toBe(true);
    expect(validNhsNumber('943 476 5918')).toBe(false);
    expect(validNhsNumber('12345')).toBe(false);
  });
  it('checks NI number format', () => {
    expect(NI_PATTERN.test(normaliseNi('ab 12 34 56 c'))).toBe(true);
    expect(NI_PATTERN.test(normaliseNi('QQ123456C'))).toBe(false); // HMRC example prefix, never issued
    expect(NI_PATTERN.test(normaliseNi('AB123456E'))).toBe(false);
  });
});

describe('GP practice picker', () => {
  it('fills in the practice details, and clears them again for "Other"', async () => {
    const { choosePractice } = await import('../src/steps');
    const { emptyForm } = await import('../src/model');
    const d = emptyForm();
    d.medical.practice = 'peel';
    d.medical.doctorName = 'Dr Someone Else';
    expect(choosePractice(d)).toBe(true);
    expect(d.medical).toMatchObject({ surgery: 'Peel Medical Centre', doctorAddress: 'Albany Road\nPeel\nIM5 1HU', doctorPhone: '01624 686968', doctorName: '' });
    d.medical.doctorName = 'Dr T Anand';
    d.medical.practice = 'other';
    choosePractice(d);
    expect(d.medical).toMatchObject({ surgery: '', doctorAddress: '', doctorPhone: '', doctorName: '' });
    // Details the parent typed are kept when they pick "Other".
    d.medical.surgery = 'Example Surgery, Liverpool';
    expect(choosePractice(d)).toBe(false);
    expect(d.medical.surgery).toBe('Example Surgery, Liverpool');
  });

  it('has a valid phone number and fits the form for every practice', async () => {
    const { GP_PRACTICES } = await import('../src/gp-practices');
    for (const p of GP_PRACTICES) {
      expect(p.phone, p.name).toMatch(/^01624 \d{6}$/);
      expect(p.name.length, p.name).toBeLessThanOrEqual(50);
      expect(p.address.join('\n').length, p.name).toBeLessThanOrEqual(150);
      expect(p.doctors.length, p.name).toBeGreaterThan(0);
    }
  });
});
