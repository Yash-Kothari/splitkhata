import { useRef, useState } from 'react';
import { View, Text, Pressable, Modal, ScrollView, Dimensions } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { useColorScheme } from 'nativewind';
import { themeColor } from '../lib/theme';

// Matches iOS Safari's actual <select> rendering on modern iOS: a compact
// menu popover anchored right at the tapped control (checkmark next to the
// selected option), not the old full-screen UIPickerView wheel and not a
// full-height bottom sheet. Positioned via measureInWindow so it opens
// right under the row that was tapped, like a native context menu.
// options may be plain strings (value === label) or {value, label} pairs -
// e.g. Split Type stores 'shared' but web displays "Split", matching
// web's <option value="shared">Split</option> pattern exactly.
function normalizeOptions(options) {
  return options.map((o) => (typeof o === 'object' && o !== null ? o : { value: o, label: String(o) }));
}

export default function PickerField({ label, value, options, onChange, labelExtra }) {
  // SVG strokes don't follow the Tailwind colour tokens, so match --color-ink by hand -
  // the fixed light-mode ink nearly vanished on the dark background.
  const { colorScheme } = useColorScheme();
  const chevronColor = themeColor('ink', colorScheme === 'dark');
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const rowRef = useRef(null);
  const listRef = useRef(null);
  const normalized = normalizeOptions(options);
  const selected = normalized.find((o) => o.value === value);

  function handleOpen() {
    rowRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      setOpen(true);
    });
  }

  function handleSelect(option) {
    onChange(option);
    setOpen(false);
  }

  const screen = Dimensions.get('window');
  const menuWidth = anchor ? Math.max(anchor.width, 200) : 200;
  const idealMenuHeight = 280;
  const spaceBelow = anchor ? screen.height - (anchor.y + anchor.height) : 0;
  const spaceAbove = anchor ? anchor.y : 0;
  // Open on whichever side has more room, and never taller than that room.
  const opensUpward = Boolean(anchor) && spaceBelow < idealMenuHeight + 20 && spaceAbove > spaceBelow;
  const maxMenuHeight = Math.max(120, Math.min(idealMenuHeight, (opensUpward ? spaceAbove : spaceBelow) - 20));
  // Upward menus hang from their bottom edge: positioning them by top with
  // the max height left a short list (Who Paid, 2 options) floating far
  // above the field it belongs to.
  const menuVertical = anchor
    ? opensUpward
      ? { bottom: screen.height - anchor.y + 6 }
      : { top: anchor.y + anchor.height + 6 }
    : {};
  const menuLeft = anchor ? Math.min(Math.max(8, anchor.x), screen.width - menuWidth - 8) : 0;

  return (
    <View>
      <View className="flex-row items-center justify-between mb-1">
        <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">{label}</Text>
        {labelExtra}
      </View>
      <Pressable
        ref={rowRef}
        onPress={handleOpen}
        className="flex-row items-center justify-between border border-ink/15 rounded-xl px-3 py-2.5 bg-paper shadow-2xs"
      >
        <Text className="font-body-medium text-sm text-ink">{selected ? selected.label : value}</Text>
        {/* Matches the exact chevron every web <select> gets (dropdownArrowClass's
            polyline SVG) - a plain "▾" glyph renders at a different weight/size
            per platform font and in muted-text gray instead of web's ink color. */}
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Polyline points="6,9 12,15 18,9" fill="none" stroke={chevronColor} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable className="flex-1" onPress={() => setOpen(false)}>
          {anchor && (
            <View
              style={{ position: 'absolute', ...menuVertical, left: menuLeft, width: menuWidth, maxHeight: maxMenuHeight }}
              className="bg-paper-card rounded-xl border border-ink/10 shadow-lg overflow-hidden"
            >
              <ScrollView ref={listRef} bounces={false}>
                {normalized.map((o) => (
                  <Pressable
                    key={o.value}
                    // A long list opens with the chosen option at the top (the rest of the list is a scroll away in
                    // both directions), not at its first option.
                    onLayout={o.value === value ? (e) => listRef.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: false }) : undefined}
                    onPress={() => handleSelect(o.value)}
                    className={`flex-row items-center justify-between px-3.5 py-2.5 ${o.value === value ? 'bg-ledger-green/10' : ''}`}
                  >
                    <Text className={`font-body-medium text-sm ${o.value === value ? 'text-ledger-green' : 'text-ink'}`}>
                      {o.label}
                    </Text>
                    {o.value === value && <Text className="text-ledger-green text-sm">✓</Text>}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}
