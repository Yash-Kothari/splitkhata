import { holdingsToCsv } from './portfolio';
import { todayISO } from './utils';

// Hands the holdings table over as a CSV file download.
export async function exportHoldingsCsv(rows) {
  const csv = holdingsToCsv(rows);
  const name = `portfolio-${todayISO()}.csv`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
