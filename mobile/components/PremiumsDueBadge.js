import DueBadge from './DueBadge';
import { subscribeToInsurance } from '../lib/firebase';
import { premiumsDueNow } from '../lib/insurance';
import { premiumsDue } from '../lib/dueCounts';

// The count on the Portfolio tab: insurance premiums that are overdue or due within the notice days and not marked paid.
const SOURCES = [[subscribeToInsurance, 'insurance']];
const count = (doc, today) => premiumsDueNow({ items: doc?.items || [], today }).length;

export default function PremiumsDueBadge() {
  return <DueBadge sources={SOURCES} count={count} store={premiumsDue} />;
}
