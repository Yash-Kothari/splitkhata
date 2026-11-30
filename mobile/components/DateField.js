// A real date input: React Native's TextInput cannot become one, so this drops down to a literal DOM <input>, valid
// because react-native-web renders with react-dom. The value is 'YYYY-MM-DD' both ways, and '' means unset.
export default function DateField({ value, onChange, className }) {
  // iPhone Safari sizes a date input from its content and ignores width:100%,
  // so it runs past its container - pin the box model explicitly.
  return (
    <input
      type="date"
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      className={className}
      style={{ display: 'block', width: '100%', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', minHeight: 44, WebkitAppearance: 'none', appearance: 'none' }}
    />
  );
}
