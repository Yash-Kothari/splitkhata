import { useEffect, useState } from 'react';
import { View, Text, Pressable, Modal } from 'react-native';
import { useAuth } from '../lib/AuthContext';
import { getJSON, setJSON } from '../lib/deviceStore';
import { tipSteps, tipsHiddenKey, onShowTips } from '../lib/tips';
import { isInstalledApp } from '../lib/homeScreen';
import { shadowStyle } from '../lib/shadow';
import { RELEASE_NOTES, unseenNotes, shownNotes, seenVersionKey, onShowWhatsNew } from '../lib/whatsNew';
import { APP_VERSION } from '../lib/version';
import WhatsNew from './WhatsNew';

// Closing the card without ticking the box hides it for this visit only (until the page is opened again).
let closedThisVisit = false;

// Shared edition: the cards shown when the app opens. "What's new" when there are changes this person has not seen (once
// each); otherwise the "How it works" tour until they tick "Don't show this again". Never both. Either can be opened again
// from Settings > Account. Mounted once, inside the signed-in tabs.
export default function WelcomeTips() {
  const { realUser, viewAs } = useAuth();
  const email = String(realUser?.email || '').toLowerCase();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [dontShow, setDontShow] = useState(false);
  const [news, setNews] = useState(null); // the release notes on show, or null

  useEffect(() => {
    if (!email || viewAs) return undefined;
    let cancelled = false;
    Promise.all([getJSON(tipsHiddenKey(email), false), getJSON(seenVersionKey(email), null)]).then(([hidden, seen]) => {
      if (cancelled) return;
      setDontShow(Boolean(hidden));
      const unseen = unseenNotes(RELEASE_NOTES, seen, APP_VERSION);
      if (unseen.length) {
        // Marked as seen when it is closed, so a reload before that shows it again.
        closedThisVisit = true;
        setNews(unseen);
        return;
      }
      setJSON(seenVersionKey(email), APP_VERSION);
      if (!hidden && !closedThisVisit) setOpen(true);
    });
    const stopTips = onShowTips(() => {
      setNews(null);
      setStep(0);
      setOpen(true);
    });
    const stopNews = onShowWhatsNew(() => {
      setOpen(false);
      setNews(shownNotes(RELEASE_NOTES, APP_VERSION));
    });
    return () => {
      cancelled = true;
      stopTips();
      stopNews();
    };
  }, [email, viewAs]);

  const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  const steps = tipSteps({ installable: touch && !isInstalledApp(window) });
  const last = step >= steps.length - 1;
  const current = steps[Math.min(step, steps.length - 1)];

  function close() {
    closedThisVisit = true;
    setOpen(false);
    setStep(0);
    setJSON(tipsHiddenKey(email), dontShow);
  }

  if (viewAs || !email) return null;
  if (news?.length) {
    return (
      <WhatsNew
        notes={news}
        onClose={() => {
          setNews(null);
          setJSON(seenVersionKey(email), APP_VERSION);
        }}
      />
    );
  }
  if (!open) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View className="flex-1 bg-black/50 items-center justify-center px-5">
        <View
          accessibilityRole="alert"
          className="w-full rounded-2xl bg-paper-card border border-ink/15 px-5 py-5"
          style={{ maxWidth: 380, ...shadowStyle({ color: '#000000', x: 0, y: 12, blur: 24, opacity: 0.25 }) }}
        >
          <View className="flex-row items-center justify-between mb-3">
            <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">How it works · {step + 1} of {steps.length}</Text>
            <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close" className="w-8 h-8 rounded-full border border-ink/15 bg-paper items-center justify-center">
              <Text className="font-body-semibold text-sm text-ink">×</Text>
            </Pressable>
          </View>
          <Text style={{ fontSize: 34 }}>{current.emoji}</Text>
          <Text className="font-display text-xl text-ink mt-2">{current.title}</Text>
          {/* A set minimum height so Next and Back stay put from one step to the next. */}
          <View className="mt-2" style={{ gap: 6, minHeight: 170 }}>
            {current.points.map((point) => (
              <View key={point} className="flex-row" style={{ gap: 8 }}>
                <Text className="font-body text-sm text-ledger-green">•</Text>
                <Text className="font-body text-sm text-muted-text flex-1">{point}</Text>
              </View>
            ))}
          </View>

          <View className="flex-row justify-center mt-3" style={{ gap: 6 }}>
            {steps.map((s, i) => (
              <View key={s.title} style={{ width: 7, height: 7, borderRadius: 4 }} className={i === step ? 'bg-ledger-green' : 'bg-ink/15'} />
            ))}
          </View>

          <Pressable onPress={() => setDontShow((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: dontShow }} className="flex-row items-center mt-4 min-h-10" style={{ gap: 10 }}>
            <View className={`w-5 h-5 rounded border items-center justify-center ${dontShow ? 'bg-ledger-green border-ledger-green' : 'border-ink/30 bg-paper'}`}>
              {dontShow ? <Text className="font-body-semibold text-xs text-white">✓</Text> : null}
            </View>
            <Text className="font-body text-sm text-ink">Don't show this again</Text>
          </Pressable>

          <View className="flex-row mt-2" style={{ gap: 10 }}>
            {step > 0 ? (
              <Pressable onPress={() => setStep(step - 1)} className="flex-1 min-h-11 rounded-xl border border-ink/15 items-center justify-center">
                <Text className="font-body-semibold text-sm text-ink">Back</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={last ? close : () => setStep(step + 1)} className="flex-1 min-h-11 rounded-xl bg-ledger-green items-center justify-center">
              <Text className="font-body-semibold text-sm text-white">{last ? 'Done' : 'Next'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
