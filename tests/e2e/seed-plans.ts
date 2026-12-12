// Seeds for the Plans, Forest and Onboarding specs (old and new app read the same keys).
// The fixed clock of parity.ts is Sat 12 Dec 2026, 10:18, so "today" is 2026-12-12.
import { seed as baseSeed, TODAY } from './seed-todos-history';

const NOW_MS = new Date('2026-12-12T10:18:00').getTime();

export function seedPlans() {
  return [
    {
      id: 'pl1',
      title: 'Gain 3 kg',
      why: 'To feel stronger at the gym',
      how: 'Eat one extra meal a day and a shake after the gym. Weigh in every Sunday morning.',
      due: '2027-02-28',
      steps: [
        { id: 'pl1a', text: 'Buy peanut butter and oats', due: '2026-12-11', done: true },
        { id: 'pl1b', text: 'Add a banana shake after lunch', due: TODAY, done: false },
        { id: 'pl1c', text: 'Weigh in on Sunday', due: '2026-12-13', done: false },
        { id: 'pl1d', text: 'Eat 4 meals a day for a week', due: '', done: false },
      ],
      created: NOW_MS - 5 * 86400000,
      doneAt: 0,
    },
    {
      id: 'pl2',
      title: 'Finish the Linux course',
      why: '',
      how: '',
      due: '2026-12-31',
      steps: [
        { id: 'pl2a', text: 'Watch the shell scripting module', due: '', done: false },
        { id: 'pl2b', text: 'Do the practice exam', due: '', done: false },
      ],
      created: NOW_MS - 9 * 86400000,
      doneAt: 0,
    },
    {
      id: 'pl3',
      title: 'Read one book',
      why: 'A calm habit before bed',
      how: '',
      due: '',
      steps: [
        { id: 'pl3a', text: 'Pick a book', due: '', done: true },
        { id: 'pl3b', text: 'Read 20 pages a night', due: '', done: true },
      ],
      created: NOW_MS - 30 * 86400000,
      doneAt: NOW_MS - 2 * 86400000,
    },
  ];
}

/** Realistic logs + to-dos, onboarded, with or without plans. */
export function seed(withPlans = true) {
  return baseSeed(withPlans ? { plans: seedPlans() } : {});
}

/** A brand new person: nothing logged, never onboarded (both apps open the questionnaire after sign-in). */
export function seedFirstRun() {
  return { data: {}, settings: {} };
}
