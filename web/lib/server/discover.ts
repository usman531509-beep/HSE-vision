/* ONVIF camera discovery (FR-A1): asks the vision service to probe its network, since that is the machine that must
   reach the cameras (this app may run elsewhere). Server-only. */
import { parseDiscovery } from '../camera/discovery';
import type { DiscoveredCamera } from '../camera/types';
import { service, SERVICE_DOWN, serviceError } from './vision';

/** The probe listens for about 3 s; allow for the service being busy with analysis. */
const DISCOVER_TIMEOUT_MS = 15_000;

export async function discoverCameras(): Promise<{ ok: true; devices: DiscoveredCamera[] } | { ok: false; error: string }> {
  let res: Response;
  try {
    res = await service('/discover', { timeoutMs: DISCOVER_TIMEOUT_MS });
  } catch {
    return { ok: false, error: SERVICE_DOWN };
  }
  if (!res.ok) return { ok: false, error: await serviceError(res, 'The analysis service could not search the network.') };
  return { ok: true, devices: parseDiscovery(await res.json().catch(() => null)) };
}
