import { describe, expect, it } from 'vitest';
import { csvRow, dataYaml, TRAINING_CLASSES, trainingUse, videoSource, yoloLine } from './training';
import { jpegSize } from '../server/jpeg';
import { parseTrainingQuery } from '../server/validate';
import { zip } from '../server/zip';

describe('training export (FR-D5)', () => {
  it('turns decisions into positives, hard negatives or nothing', () => {
    expect(trainingUse({ review: 'confirmed' })).toBe('positive');
    expect(trainingUse({ review: 'escalated' })).toBe('positive');
    expect(trainingUse({ review: 'false_alarm', reason: 'Wrong object detected' })).toBe('negative');
    expect(trainingUse({ review: 'false_alarm', reason: 'Not a violation' })).toBe('negative');
    expect(trainingUse({ review: 'false_alarm', reason: 'Picture too poor to tell' })).toBeNull();
    expect(trainingUse({ review: 'false_alarm', reason: 'Other' })).toBeNull();
    expect(trainingUse({ review: 'merged' })).toBeNull();
    expect(trainingUse({ review: 'needs_review' })).toBeNull();
  });

  it('writes a YOLO line: class id, centre and size as fractions of the image', () => {
    const id = TRAINING_CLASSES.indexOf('possible_missing_ppe');
    expect(yoloLine('possible_missing_ppe', [320, 180, 640, 360], 1280, 720)).toBe(`${id} 0.500000 0.500000 0.500000 0.500000`);
    expect(yoloLine('restricted_zone_entry', [0, 0, 128, 72], 1280, 720)).toBe('0 0.050000 0.050000 0.100000 0.100000');
  });

  it('clips boxes to the image and drops boxes outside it', () => {
    // Half the box hangs off the left edge: only the visible half is labelled.
    expect(yoloLine('restricted_zone_entry', [-100, 0, 200, 720], 1280, 720)).toBe('0 0.039063 0.500000 0.078125 1.000000');
    expect(yoloLine('restricted_zone_entry', [1300, 0, 50, 50], 1280, 720)).toBeNull();
  });

  it('writes no line for a stored type that is not a class now (its pack is switched off)', () => {
    expect(yoloLine('retired_rule' as never, [0, 0, 128, 72], 1280, 720)).toBeNull();
  });

  it('names every class in data.yaml by its id', () => {
    const yaml = dataYaml();
    TRAINING_CLASSES.forEach((t, i) => expect(yaml).toContain(`  ${i}: ${t}\n`));
  });

  it('quotes CSV cells only when needed and tells sources apart', () => {
    expect(csvRow(['a', 'b,c', 'say "hi"', 3])).toBe('a,"b,c","say ""hi""",3\n');
    expect(videoSource({ id: 'live-1', src: '' })).toBe('live');
    expect(videoSource({ id: 'v-aisle', src: '/camera/aisle-b.mp4' })).toBe('sample');
    expect(videoSource({ id: 'up-1', src: '/api/videos/up-1/file?kind=video' })).toBe('upload');
  });

  it('checks the export filters', () => {
    expect(parseTrainingQuery(new URLSearchParams(''))).toEqual({ ok: true, value: { use: 'all', from: undefined, to: undefined } });
    expect(parseTrainingQuery(new URLSearchParams('decision=negative&from=2026-11-01'))).toMatchObject({ ok: true, value: { use: 'negative', from: '2026-11-01' } });
    expect(parseTrainingQuery(new URLSearchParams('decision=maybe')).ok).toBe(false);
    expect(parseTrainingQuery(new URLSearchParams('to=yesterday')).ok).toBe(false);
  });
});

describe('export files', () => {
  it('reads the pixel size from a JPEG header', () => {
    // SOI, an APP0 segment, then SOF0 with height 720 and width 1280.
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0xd0, 0x05, 0x00, 0x03, 0, 0, 0, 0, 0, 0]);
    expect(jpegSize(jpeg)).toEqual({ w: 1280, h: 720 });
    expect(jpegSize(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });

  it('writes a stored zip with a central directory', () => {
    const out = zip([{ name: 'a.txt', data: Buffer.from('hello') }, { name: 'labels/b.txt', data: Buffer.from('') }]);
    expect(out.readUInt32LE(0)).toBe(0x04034b50);
    const end = out.length - 22;
    expect(out.readUInt32LE(end)).toBe(0x06054b50);
    expect(out.readUInt16LE(end + 10)).toBe(2);
    // The central directory starts where the end record says it does.
    expect(out.readUInt32LE(out.readUInt32LE(end + 16))).toBe(0x02014b50);
    expect(out.subarray(30 + 'a.txt'.length, 30 + 'a.txt'.length + 5).toString()).toBe('hello');
  });
});
