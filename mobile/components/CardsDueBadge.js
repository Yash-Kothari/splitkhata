import { useEffect, useState } from 'react';
import { subscribeToCreditCards, subscribeToCardTransactions, subscribeToCardBillingCycles } from '../lib/firebase';
import { computeCardDueReminders, todayISO } from '../lib/utils';
import { reportError } from '../lib/errorReporting';
import { setCardsDueCount } from '../lib/cardsDueStore';

// The count on the Cards tab: unpaid bills that are overdue or due within 5 days - the same list the Cards tab shows at the
// top (computeCardDueReminders), so marking a bill paid there takes it off the count. It only reads. Draws nothing.
function Count() {
  const [cards, setCards] = useState(null);
  const [transactions, setTransactions] = useState(null);
  const [cycles, setCycles] = useState(null);
  // A bill comes due as the days pass, with nothing in the data changing: look again when the app comes back to the front.
  const [today, setToday] = useState(todayISO);

  useEffect(() => subscribeToCreditCards(setCards, (err) => reportError(err, 'Could not load credit cards')), []);
  useEffect(() => subscribeToCardTransactions(setTransactions, (err) => reportError(err, 'Could not load card transactions')), []);
  useEffect(() => subscribeToCardBillingCycles(setCycles, (err) => reportError(err, 'Could not load billing cycles')), []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setToday(todayISO());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Not until all three have answered: bills marked paid would otherwise count for a moment.
  useEffect(() => {
    if (cards && transactions && cycles) setCardsDueCount(computeCardDueReminders(cards, transactions, cycles, today).length);
  }, [cards, transactions, cycles, today]);

  return null;
}

// Starts a few seconds after the app opens, so it does not compete with the first screen.
export default function CardsDueBadge() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  return ready ? <Count /> : null;
}
