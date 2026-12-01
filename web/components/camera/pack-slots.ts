/* The UI extension points of the camera core: places where a pack (lib/camera/pack.ts) shows its own pieces.
   Registered in components/camera/packs.ts, kept apart from lib so server code never loads React. */
import type { ComponentType } from 'react';
import type { LiveStatus } from '@/lib/camera/types';

export interface PackUi {
  /** The pack it belongs to (CameraPack.id); shown only while that pack is in use. */
  id: string;
  /** A section of the panel under a live picture, after what the core tracks. */
  LiveSection?: ComponentType<{ status: LiveStatus }>;
}
