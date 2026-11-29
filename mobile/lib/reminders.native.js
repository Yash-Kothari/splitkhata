// Local notifications: scheduled on the phone itself, so no server is involved and nothing leaves the device.
import * as Notifications from 'expo-notifications';

export const REMINDERS_SUPPORTED = true;
const HOUR = 10;

// Shown even when the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function askPermission() {
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

// One run at a time: two overlapping ones could cancel what the other had just scheduled.
let queue = Promise.resolve(0);

// Replaces everything scheduled with `list` ({ id, date, title, body }) and says how many are now waiting. Without
// permission nothing is scheduled; it is never asked for from here.
export function scheduleReminders(list) {
  const run = async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!list.length || !(await Notifications.getPermissionsAsync()).granted) return 0;
    for (const r of list) {
      const [y, m, d] = r.date.split('-').map(Number);
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(y, m - 1, d, HOUR) },
      });
    }
    return (await Notifications.getAllScheduledNotificationsAsync()).length;
  };
  queue = queue.then(run, run);
  return queue;
}
