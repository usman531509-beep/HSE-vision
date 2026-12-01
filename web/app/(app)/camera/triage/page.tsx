import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TriageView } from '@/components/views/triage';

export const metadata: Metadata = { title: 'Triage' };

/* Under /camera so it shares the camera module's state (app/(app)/camera/layout.tsx).
   The view reads ?event= from the URL, which is only known per request, so it sits inside Suspense. */
export default function Page() {
  return <Suspense><TriageView /></Suspense>;
}
