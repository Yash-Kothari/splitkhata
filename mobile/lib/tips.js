// The shared app's "How it works" card: what the app does, shown when it opens until the person says not to (per account, in
// this browser's own storage - nothing is saved on the server). Pure helpers here; the card is components/WelcomeTips.js.

// `installable`: a phone or tablet browser tab (not the Home Screen app), where adding it to the Home Screen is worth saying.
// Each step is a title and a few short points. Only things the shared app really has - a point here is a promise.
export function tipSteps({ installable = false } = {}) {
  const steps = [];
  if (installable) {
    steps.push({
      emoji: '📲',
      title: 'Add it to your Home Screen',
      points: [
        'iPhone: tap Share in Safari, then Add to Home Screen.',
        'Android: open the browser menu, then Install app.',
        'Open it from there and it feels like any other app.',
      ],
    });
  }
  steps.push(
    {
      emoji: '👤',
      title: 'Personal: who owes you',
      points: ['What you owe and are owed, person by person.', 'Added up across all your groups and one-to-one tabs.'],
    },
    {
      emoji: '👥',
      title: 'Groups for shared expenses',
      points: [
        'Make one for a flat, a trip or anything shared.',
        'Add people by their Gmail address.',
        'They see the group when they sign in with that Gmail.',
      ],
    },
    {
      emoji: '🧾',
      title: 'Add an expense your way',
      points: [
        'Split: shared evenly between the people you pick.',
        'Custom Amounts: exact amounts or a ratio.',
        'Owed: one person owes all of it. Personal: not shared.',
        'Tick Refund for money that came back.',
      ],
    },
    {
      emoji: '🗂️',
      title: 'Categories for each group',
      points: [
        'Every group has its own list, such as Utilities, Eating Out or Fuel.',
        'Open a group, then Settings > Ledger to add or change them.',
      ],
    },
    {
      emoji: '🎯',
      title: 'Budgets and forecast',
      points: [
        'Set a monthly limit for the group, or for single categories.',
        'Set them in Settings > Ledger with the group open.',
        'You are warned when a category gets close to its limit.',
        'A forecast shows when you are on course to go over.',
      ],
    },
    {
      emoji: '📊',
      title: 'Find and follow your spending',
      points: [
        'Charts by category and by month.',
        'Search inside a group with 🔎.',
        'Pin important entries, and undo a delete straight away.',
        'Download a CSV or backup in Settings > Data & Backup.',
      ],
    },
    {
      emoji: '🤝',
      title: 'Just the two of you?',
      points: ['Use Split with Someone on the Personal tab.', 'It keeps a one-to-one tab, with no group needed.'],
    },
    {
      emoji: '✅',
      title: 'Settle up, then leave',
      points: [
        'Press Settle Up to record a payment.',
        'You can leave a group only when you are settled up.',
        'Change your name or delete your account in Settings > Account.',
      ],
    },
  );
  return steps;
}

// Where "don't show again" is remembered: one key per account, so two people sharing a browser each decide for themselves.
export const tipsHiddenKey = (email) => `splitkhata_tips_hidden_${String(email || '').trim().toLowerCase()}`;

// "How it works" in Settings asks the card to open again. One card is mounted; it listens here.
const openers = new Set();
export function onShowTips(fn) {
  openers.add(fn);
  return () => openers.delete(fn);
}
export function showTips() {
  openers.forEach((fn) => fn());
}
