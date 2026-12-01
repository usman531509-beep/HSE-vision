import type { Metadata } from 'next';
import { SensorsView } from '@/components/views/sensors';

export const metadata: Metadata = { title: 'Sensor map' };

export default function Page() {
  return <SensorsView />;
}
