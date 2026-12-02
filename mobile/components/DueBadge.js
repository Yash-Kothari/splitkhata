import { useEffect, useState } from 'react';
import { reportError } from '../lib/errorReporting';
import { todayISO } from '../lib/utils';

// The shared part of the tab counts. `sources` are [subscribe, what-failed] pairs; `count` gets their latest data in the
// same order, then today. It only reads. Draws nothing.
function Counter({ sources, count, store }) {
  const [data, setData] = useState(() => sources.map(() => undefined));
  // A payment comes due as the days pass, with nothing in the data changing: look again when the app comes back to the front.
  const [today, setToday] = useState(todayISO);

  useEffect(() => {
    const stops = sources.map(([subscribe, what], i) =>
      subscribe(
        (value) => setData((d) => d.map((x, n) => (n === i ? value : x))),
        (err) => reportError(err, `Could not load ${what}`),
      ),
    );
    return () => stops.forEach((stop) => stop());
    // `sources` is a constant of the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setToday(todayISO());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Not until everything has answered: something marked paid would otherwise count for a moment.
  useEffect(() => {
    if (data.every((x) => x !== undefined)) store.set(count(...data, today));
  }, [data, today, count, store]);

  return null;
}

// Starts a few seconds after the app opens, so it does not compete with the first screen.
export default function DueBadge(props) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  return ready ? <Counter {...props} /> : null;
}
