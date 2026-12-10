import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { PERSON_CROP } from '@/lib/camera/people';
import { uploadDir } from '@/lib/server/analysis';
import { getVideo, listEvents } from '@/lib/server/camera-db';
import { evidencePath, requestEvidence } from '@/lib/server/evidence';
import { problem } from '@/lib/server/validate';
import { handler } from '@/lib/server/route';

/** Files the vision service writes for each upload. */
const FILES = {
  video: ['video.mp4', 'video/mp4'],
  poster: ['poster.jpg', 'image/jpeg'],
  sprite: ['sprite.jpg', 'image/jpeg'],
} as const;
/** An event's evidence (FR-B4), asked for with &event=<event id>. */
const EVIDENCE = {
  'event-clip': ['clip', 'video/mp4'], 'event-frame': ['frame', 'image/jpeg'], 'event-note': ['note', 'text/plain; charset=utf-8'],
} as const;
/** A live clip's crop of one of its people as another camera of the area saw them, asked for with &name=<file>. */
const PERSON = 'person';
type Kind = keyof typeof FILES | keyof typeof EVIDENCE | typeof PERSON;

/** Serves an analysed upload or an event's evidence. Video supports Range requests, which the browser needs to seek. */
export const GET = handler(async (request: Request, ctx: RouteContext<'/api/videos/[id]/file'>) => {
  const { id } = await ctx.params;
  const params = new URL(request.url).searchParams;
  const kind = params.get('kind') as Kind | null;
  if (!kind || !(kind in FILES || kind in EVIDENCE || kind === PERSON)) return problem(400, 'Ask for kind=video, poster, sprite, event-clip, event-frame, event-note or person.');
  if (!getVideo(id)) return problem(404, 'That video does not exist.');

  let file: string;
  let type: string;
  if (kind === PERSON) {
    const name = params.get('name') ?? '';
    // Only names the vision service writes: never a path out of the clip's folder.
    if (!PERSON_CROP.test(name)) return problem(400, 'That is not a person crop.');
    file = path.join(/*turbopackIgnore: true*/ uploadDir(id), name);
    type = 'image/jpeg';
  } else if (kind in EVIDENCE) {
    const eventId = params.get('event') ?? '';
    if (!listEvents().some((e) => e.id === eventId && e.videoId === id)) return problem(404, 'That event does not exist.');
    const [what, mime] = EVIDENCE[kind as keyof typeof EVIDENCE];
    file = evidencePath(id, eventId, what);
    type = mime;
  } else {
    const [name, mime] = FILES[kind as keyof typeof FILES];
    // Uploads are created at runtime, not part of the source; tell the bundler not to trace this path.
    file = path.join(/*turbopackIgnore: true*/ uploadDir(id), name);
    type = mime;
  }
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    // Evidence is made on request: ask now (events made before evidence existed, or after a rule change). Not for a
    // missing AI note: with no VLM configured there never is one, and asking on every view would cut clips for nothing.
    if (kind in EVIDENCE && kind !== 'event-note') void requestEvidence(id);
    return problem(404, 'That file is not ready yet.');
  }

  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) {
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { ...headers, 'Content-Length': String(size) } });
  }
  // "bytes=start-end", "bytes=start-" or "bytes=-suffixLength".
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
  }
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
    status: 206,
    headers: { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}` },
  });
});
