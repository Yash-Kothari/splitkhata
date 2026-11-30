import { hexToRgba } from './theme';

// One shadow, written once, as CSS boxShadow (react-native-web warns about the shadowColor / shadowOffset /
// shadowOpacity / shadowRadius props).
export function shadowStyle({ color = '#000000', x = 0, y = 0, blur = 0, opacity = 0.1 }) {
  return { boxShadow: `${x}px ${y}px ${blur}px ${hexToRgba(color, opacity)}` };
}
