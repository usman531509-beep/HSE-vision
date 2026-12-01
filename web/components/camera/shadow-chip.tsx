/* The tag on an event whose rule runs in shadow mode (FR-C4), the same wherever events are listed. */
import { RULE_MODE } from '@/lib/camera/rule-modes';
import { Chip } from '../ui';

export function ShadowChip() {
  return <Chip tone="info">{RULE_MODE.shadow.label}</Chip>;
}
