// The shared app's "How it works" card: what the app does, shown when it opens until the person says not to (per account, in
// this browser's own storage - nothing is saved on the server). Pure helpers here; the card is components/WelcomeTips.js.

// `installable`: a phone or tablet browser tab (not the Home Screen app), where adding it to the Home Screen is worth saying.
export function tipSteps({ installable = false } = {}) {
  const steps = [];
  if (installable) {
    steps.push({
      emoji: '📲',
      title: 'Add it to your Home Screen',
      text: 'On an iPhone, tap Share in Safari, then Add to Home Screen. On Android, open the browser menu, then Install app. Open it from there and it feels like any other app.',
    });
  }
  steps.push(
    {
      emoji: '👤',
      title: 'Personal: who owes you',
      text: 'One place for what you owe and are owed, with everyone, across all your groups and one-to-one tabs.',
    },
    {
      emoji: '👥',
      title: 'Groups for shared expenses',
      text: 'Make a group, then add people by their Gmail address. Anyone who signs in with that Gmail sees the group, and their name shows up from their Google account.',
    },
    {
      emoji: '🤝',
      title: 'Just the two of you?',
      text: 'Use Split with Someone on the Personal tab to keep a one-to-one tab with a person, with no group needed.',
    },
    {
      emoji: '✅',
      title: 'Settle up, then leave',
      text: 'Record a payment to settle a balance. You can leave a group only when you are settled up. Change your name or delete your account in Settings > Account.',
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
