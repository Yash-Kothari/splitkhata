import { useRef, useState } from 'react';
import { View } from 'react-native';
import { partAt, ringFraction } from '../lib/chartTouch';

// Pointing at ring charts and split bars (line and column graphs use TapColumns in PortfolioLineChart.js).

export function ringAt(e) {
  const box = e.currentTarget.getBoundingClientRect();
  return ringFraction(e.nativeEvent.clientX - (box.left + box.width / 2), e.nativeEvent.clientY - (box.top + box.height / 2));
}

export function barAt(e) {
  const box = e.currentTarget.getBoundingClientRect();
  return (e.nativeEvent.clientX - box.left) / box.width;
}

// The part a mouse is over, or a finger picked. `keys` name the parts, so a pick survives the figures changing. A mouse
// shows a part only while over it; a finger's pick stays, can be slid to another part, and a second tap clears it.
export function usePartPick(keys, shares, fractionAt, whole) {
  const [hovered, setHovered] = useState(null);
  const [pinned, setPinned] = useState(null);
  const touch = useRef(null);
  const under = (e) => {
    const i = partAt(fractionAt(e), shares, whole);
    return i < 0 ? null : keys[i];
  };
  const known = (key) => (key != null && keys.includes(key) ? key : null);
  const isMouse = (e) => e.nativeEvent.pointerType === 'mouse';
  const handlers = {
    onPointerDown: (e) => {
      if (isMouse(e)) return;
      const key = under(e);
      touch.current = { before: pinned, start: key, moved: false };
      setPinned(key);
    },
    onPointerMove: (e) => {
      const key = under(e);
      if (isMouse(e)) {
        setHovered(key);
        return;
      }
      const t = touch.current;
      if (!t || (!t.moved && key === t.start)) return;
      t.moved = true;
      setPinned(key);
    },
    onPointerUp: () => {
      const t = touch.current;
      touch.current = null;
      if (t && !t.moved && t.before === t.start) setPinned(null);
    },
    // The page took the finger over to scroll: leave things as they were.
    onPointerCancel: () => {
      const t = touch.current;
      touch.current = null;
      if (t) setPinned(t.before);
    },
    onPointerLeave: (e) => {
      if (isMouse(e)) setHovered(null);
    },
  };
  return { shown: known(hovered) ?? known(pinned), pinned: known(pinned), setPinned, handlers };
}

// Lies over a ring chart, because react-native-svg shapes take no pointer on the website. It is cut to the ring's shape,
// so a finger going round the ring does not scroll the page while one in the middle or the corners still does.
export function RingPointer({ size, innerR, outerR, handlers }) {
  const c = size / 2;
  const circle = (r) => `M ${c - r} ${c} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0 Z`;
  return (
    <View
      {...handlers}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: size,
        height: size,
        clipPath: `path(evenodd, "${circle(outerR + 4)} ${circle(Math.max(innerR - 8, 1))}")`,
        touchAction: 'none',
        userSelect: 'none',
        cursor: 'pointer',
      }}
    />
  );
}
