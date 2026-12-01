import { Redirect } from 'expo-router';

// The tab only opens the shared app in a new tab (see the listener in _layout.js); this is where a direct visit lands.
export default function SharedLink() {
  return <Redirect href="/household" />;
}
