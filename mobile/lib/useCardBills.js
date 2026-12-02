import { computeCardBillSummary } from './utils';

// Card bills billed and not marked paid, for one person (with shared cards) or everyone. `data` is useHealthData's.
export function cardBills(data, owner, today) {
  return computeCardBillSummary(data.cards, data.cardTransactions, data.billingCycles, today)
    .people.filter((x) => !owner || x.owner === owner || x.owner === 'Shared')
    .flatMap((x) =>
      x.cards.flatMap((c) =>
        c.statements
          ? c.statements.map((s) => ({ id: s.txnId, name: c.name, amount: s.amount, dueDate: s.dueDate }))
          : c.billed
            ? [{ id: c.cardId, name: c.name, amount: c.billed.amount, dueDate: c.billed.dueDate }]
            : [],
      ),
    );
}
