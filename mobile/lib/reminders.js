// Phone reminders on the website: there are none (nothing can alert you with the site closed). The iPhone app uses
// reminders.native.js.
export const REMINDERS_SUPPORTED = false;
export const askPermission = async () => false;
export const scheduleReminders = async (/** @type {any[]} */ _list) => 0;
