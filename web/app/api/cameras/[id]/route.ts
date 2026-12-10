import { cameraUsage, countCameras, deleteCamera, getCamera, updateCamera } from '@/lib/server/camera-db';
import { maskStreamUrl, unmaskStreamUrl } from '@/lib/camera/stream';
import { syncStream } from '@/lib/server/live';
import { parseCamera, problem, readJson } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** Saves a camera's name, area, rules, stream address, check rate and live on/off. A changed address or switch starts,
    restarts or stops live analysis, and a changed rate restarts it; if the analysis service cannot be told, the camera is still saved and the
    Live view shows why it is not running. */
export const PUT = handler(async (request: Request, ctx: RouteContext<'/api/cameras/[id]'>) => {
  const { id } = await ctx.params;
  const before = getCamera(id);
  if (!before) return problem(404, `Camera ${id} does not exist.`);
  const body = await readJson(request);
  // The browser only ever sees a masked password; a mask sent back means "keep the saved one".
  const url = typeof body === 'object' && body !== null ? (body as { streamUrl?: unknown }).streamUrl : undefined;
  // A body without a check rate keeps the saved one rather than resetting it to the default.
  const parsed = parseCamera(id, { checkFps: before.checkFps, liveOn: before.liveOn, ...(body as object), streamUrl: typeof url === 'string' ? unmaskStreamUrl(url.trim(), before.streamUrl) : url });
  if (!parsed.ok) return problem(400, parsed.error);
  const saved = updateCamera(parsed.value);
  if (!saved) return problem(404, `Camera ${id} does not exist.`);
  // The vision service holds the rate and the area (which cameras it links, doc 08) as well as the address.
  const settingsChanged = saved.streamUrl !== '' && (before.checkFps !== saved.checkFps || before.area !== saved.area);
  if (before.streamUrl !== saved.streamUrl || settingsChanged || before.liveOn !== saved.liveOn) await syncStream(saved, new URL(request.url).origin);
  return Response.json({ ...saved, streamUrl: maskStreamUrl(saved.streamUrl) });
}, { write: true });

/** Deletes an empty camera. Refused while it still has videos or areas, or if it is the last camera. */
export const DELETE = handler(async (request: Request, ctx: RouteContext<'/api/cameras/[id]'>) => {
  const { id } = await ctx.params;
  if (!getCamera(id)) return problem(404, `Camera ${id} does not exist.`);
  if (countCameras() <= 1) return problem(409, 'Keep at least one camera. Add another camera before deleting this one.');
  const { videos, zones } = cameraUsage(id);
  if (videos || zones) {
    const parts = [videos && `${videos} ${videos === 1 ? 'video' : 'videos'}`, zones && `${zones} ${zones === 1 ? 'area' : 'areas'}`].filter(Boolean);
    return problem(409, `${id} still has ${parts.join(' and ')}. Delete ${videos + zones === 1 ? 'it' : 'them'} first.`);
  }
  const camera = getCamera(id);
  deleteCamera(id);
  if (camera?.streamUrl) await syncStream({ ...camera, streamUrl: '' }, new URL(request.url).origin);
  return new Response(null, { status: 204 });
}, { write: true });
