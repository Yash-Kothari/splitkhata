// What deserves a look today, gathered from figures the Portfolio tab already works out, for the card on Overview.
// Pure; tested in tests/attention.test.mjs. Each item is { key, level, text, section? , settings? }: `section` is the part of
// the tab that explains it, `settings` the settings page that fixes it.
import { daysBetween, formatShortDate, nudgeTarget } from './portfolio.js';
import { nextAdvanceDate, ADVANCE_TAX_MIN } from './gainsReport.js';
import { PREMIUM_NOTICE_DAYS } from './insurance.js';

export const MIX_DRIFT_POINTS = 5;
export const DATES_DAYS = 30;
// The tax-free gain is worth a line from this much, and turns urgent this close to 31 March.
export const HARVEST_MIN = 1000;
export const HARVEST_URGENT_DAYS = 60;

const ORDER = { old: 0, stale: 1, info: 2 };
const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;
const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

export function attentionItems({ nudges = [], premiums = [], goals = [], mix = null, harvest = [], dates = null, cover = null, gainsTax = [], today, money, showOwner = false }) {
  /** @type {{ key: string, level: 'old'|'stale'|'info', text: string, section?: string, settings?: string|null, paid?: { id: string, date: string } }[]} */
  const out = nudges.map((n) => ({ key: n.key, level: /** @type {'old'|'stale'} */ (n.level === 'old' ? 'old' : 'stale'), text: n.text, settings: nudgeTarget(n.key) }));

  // A premium shows from the notice days before it is due, and stays until it is marked paid.
  for (const p of premiums) {
    if (!(p.next && p.days <= PREMIUM_NOTICE_DAYS)) continue;
    const who = `${p.name}${showOwner && p.owner ? ` (${p.owner})` : ''}: premium of ${money(p.premium)}`;
    out.push({
      key: `premium-${p.id}`,
      level: 'old',
      text: p.days < 0 ? `${who} was due on ${date(p.next)}, ${-p.days} day${p.days === -1 ? '' : 's'} ago.` : `${who} due ${inDays(p.days)}, on ${date(p.next)}.`,
      section: 'plan',
      paid: { id: p.id, date: p.next },
    });
  }

  // `cover` is null until spending and policies are loaded.
  if (cover && cover.gap > 0 && cover.pct != null) {
    out.push({ key: 'life-cover', level: 'stale', text: `${cover.owner ? `${cover.owner}’s life` : 'Life'} cover recorded is ${Math.round(cover.pct)}% of the need, ${money(cover.gap)} short.`, section: 'health' });
  }
  if (cover && !cover.hasHealth) {
    out.push({ key: 'health-cover', level: 'stale', text: 'No health policy is recorded. Add yours in Settings, including cover from work.', settings: 'portfolioInsurance' });
  }

  for (const g of goals) {
    if (g.onTrack) continue;
    out.push({ key: `goal-${g.id}`, level: 'stale', text: `${g.name} is on course to fall short by ${money(g.short)}.`, section: 'plan' });
  }

  const advance = nextAdvanceDate(today);
  for (const { owner, tax } of gainsTax) {
    if (!advance || !(tax >= ADVANCE_TAX_MIN)) continue;
    const left = daysBetween(today, advance);
    out.push({
      key: `advance-${owner}`,
      level: left <= 30 ? 'old' : 'stale',
      text: `${showOwner ? `${owner}: about` : 'About'} ${money(tax)} of tax on gains booked this year. The next advance tax date is ${date(advance)}, ${inDays(left)}.`,
      section: 'plan',
    });
  }

  const drifted = (mix?.classes || [])
    .filter((c) => c.target != null && Math.abs(c.pct - c.target) >= MIX_DRIFT_POINTS)
    .sort((a, b) => Math.abs(b.pct - b.target) - Math.abs(a.pct - a.target));
  if (drifted.length) {
    const say = (c) => `${c.label} ${Math.round(Math.abs(c.pct - c.target))} points ${c.pct > c.target ? 'over' : 'under'}`;
    out.push({ key: 'mix', level: 'stale', text: `Asset mix is off your target: ${drifted.map(say).join(', ')}.`, section: 'insights' });
  }

  for (const { owner, h } of harvest) {
    if (!(h.gain >= HARVEST_MIN)) continue;
    out.push({
      key: `harvest-${owner}`,
      level: daysBetween(today, h.fy.end) <= HARVEST_URGENT_DAYS ? 'stale' : 'info',
      text: `${showOwner ? `${owner}: ` : ''}${money(h.gain)} of long-term gain could be booked tax-free before ${date(h.fy.end)}.`,
      section: 'plan',
    });
  }

  if (dates?.count) {
    const all = [...dates.longTerm, ...dates.exitLoad, ...dates.unlock];
    const first = all.map((e) => e.first).sort()[0];
    const kinds = [
      dates.longTerm.length ? 'turn long term' : null,
      dates.exitLoad.length ? 'pay less exit load' : null,
      dates.unlock.length ? 'leave lock-in' : null,
    ].filter(Boolean);
    const funds = new Set(all.map((e) => e.key)).size;
    out.push({
      key: 'dates',
      level: 'info',
      text: `Units in ${funds} ${funds === 1 ? 'fund' : 'funds'} ${kinds.join(' or ')} in the next ${DATES_DAYS} days, from ${date(first)}.`,
      section: 'plan',
    });
  }

  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}
