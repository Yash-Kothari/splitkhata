import { lazy, Suspense, useEffect, useState } from 'react';
import { usePathname } from 'expo-router';

// The count needs the whole Portfolio engine, so it is loaded a few seconds after the app opens, and not at all while the
// Portfolio tab is open (the tab counts for itself).
const Badge = lazy(() => import('./PortfolioBadge'));

export default function PortfolioBadgeLoader() {
  const pathname = usePathname();
  const [due, setDue] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDue(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  if (!due || pathname === '/portfolio') return null;
  return (
    <Suspense fallback={null}>
      <Badge />
    </Suspense>
  );
}
