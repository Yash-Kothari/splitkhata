import { View, Text, ActivityIndicator } from 'react-native';
import PortfolioShell from './PortfolioShell';
import PortfolioPills from './PortfolioPills';
import useReminderSync from '../lib/useReminderSync';
import { REMINDER_TYPES } from '../lib/reminderPlan';
import { REMINDERS_SUPPORTED, askPermission } from '../lib/reminders';
import { notify } from '../lib/dialogs';

// Settings page: which reminders this phone shows.
export default function PortfolioReminders({ policies, hasSips }) {
  const { settings, scheduled, change } = useReminderSync({ policies, hasSips, ready: true });
  const subtitle = 'Alerts at 10 in the morning, even with the app closed. They never show amounts.';
  if (!REMINDERS_SUPPORTED) {
    return (
      <PortfolioShell variant="settings" title="Phone Reminders" subtitle={subtitle}>
        <Text className="font-body text-sm text-muted-text">Set these in the iPhone app. The website cannot alert you when it is closed.</Text>
      </PortfolioShell>
    );
  }
  if (!settings) return <ActivityIndicator />;
  const toggle = async (key, on) => {
    if (on && !(await askPermission())) {
      notify('Notifications Are Off', 'Allow notifications for Splitkhata in the iPhone Settings app, then switch this on again.');
      return;
    }
    change({ ...settings, [key]: on });
  };
  const any = Object.values(settings).some(Boolean);
  return (
    <PortfolioShell variant="settings" title="Phone Reminders" subtitle={subtitle}>
      {REMINDER_TYPES.map(([key, title, when]) => (
        <View key={key} className="border-b border-ink/10 pb-3 gap-1.5">
          <Text className="font-body-semibold text-sm text-ink">{title}</Text>
          <Text className="font-body text-2xs text-muted-text">{when}</Text>
          <PortfolioPills options={[[true, 'On'], [false, 'Off']]} value={settings[key]} onChange={(on) => toggle(key, on)} />
        </View>
      ))}
      <Text className="font-body text-xs text-muted-text">
        {!any ? 'Nothing is switched on.' : scheduled == null ? 'Scheduling…' : `${scheduled} reminders waiting on this phone.`} They are set a few months ahead, so open Portfolio now and then. Card reminders do not know whether a bill is already paid.
      </Text>
    </PortfolioShell>
  );
}
