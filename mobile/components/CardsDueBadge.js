import DueBadge from './DueBadge';
import { subscribeToCreditCards, subscribeToCardTransactions, subscribeToCardBillingCycles } from '../lib/firebase';
import { computeCardDueReminders } from '../lib/utils';
import { cardsDue } from '../lib/dueCounts';

// The count on the Cards tab: unpaid bills that are overdue or due within the notice days - the same list the Cards tab
// shows at the top (computeCardDueReminders), so marking a bill paid there takes it off the count.
const SOURCES = [
  [subscribeToCreditCards, 'credit cards'],
  [subscribeToCardTransactions, 'card transactions'],
  [subscribeToCardBillingCycles, 'billing cycles'],
];
const count = (cards, transactions, cycles, today) => computeCardDueReminders(cards, transactions, cycles, today).length;

export default function CardsDueBadge() {
  return <DueBadge sources={SOURCES} count={count} store={cardsDue} />;
}
