import { useCallback, useEffect, useState } from 'react';
import { subscribeToCreditCards } from './firebase';
import { getJSON, setJSON } from './deviceStore';
import { reportError } from './errorReporting';
import { todayISO } from './utils';
import { planReminders, NO_REMINDERS } from './reminderPlan';
import { REMINDERS_SUPPORTED, scheduleReminders } from './reminders';

const KEY = 'phone_reminders';
// The Portfolio tab and the Settings page both schedule, so they must see the same choices: a change on one reaches the
// other at once, or the tab would put back what had just been switched off.
const listeners = new Set();
let latest = null;

// Keeps the phone's scheduled reminders in step with the choices made on this device and the latest card and policy
// dates. `ready` is false while the portfolio is loading, so a half-loaded list never replaces a full one. On the
// website it does nothing.
export default function useReminderSync({ policies, hasSips, ready }) {
  const [settings, setSettings] = useState(null);
  const [cards, setCards] = useState(null);
  const [scheduled, setScheduled] = useState(null);

  useEffect(() => {
    if (!REMINDERS_SUPPORTED) return undefined;
    let live = true;
    listeners.add(setSettings);
    getJSON(KEY, null).then((stored) => live && setSettings(latest || { ...NO_REMINDERS, ...(stored || {}) }));
    const stop = subscribeToCreditCards(setCards, (err) => reportError(err, 'Could not load credit cards'));
    return () => {
      live = false;
      listeners.delete(setSettings);
      stop();
    };
  }, []);

  const list = REMINDERS_SUPPORTED && ready && settings && cards ? planReminders({ settings, cards, policies: policies || [], hasSips, today: todayISO() }) : null;
  const key = list ? JSON.stringify(list) : null;
  useEffect(() => {
    if (key == null) return;
    scheduleReminders(JSON.parse(key)).then(setScheduled, (err) => reportError(err, 'Could not schedule the reminders'));
  }, [key]);

  const change = useCallback((next) => {
    latest = next;
    listeners.forEach((listener) => listener(next));
    setJSON(KEY, next);
  }, []);
  return { settings, scheduled, change };
}
