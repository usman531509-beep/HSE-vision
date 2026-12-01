import type { Metadata } from 'next';
import { TriageView } from '@/components/views/triage';

export const metadata: Metadata = { title: 'Triage' };

/* Under /camera so it shares the camera module's state (app/(app)/camera/layout.tsx). */
export default function Page() {
  return <TriageView />;
}
