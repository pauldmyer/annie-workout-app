import { describe, expect, test } from 'vitest';
import { STORAGE_FULL_MESSAGE } from '../shared/video-limits';
import { inviteAndJoin, makeServer, signIn, TRAINER_EMAIL, type Server } from './test-kit';

// Annie's form videos: the upload ticket is trainer-only and checks type, size and quota first;
// the bytes go straight to storage; replacing never deletes the old file.

const MP4 = (n: number): Uint8Array<ArrayBuffer> => new Uint8Array(new ArrayBuffer(n)).fill(7);
async function world(overrides = {}) {
  const s = makeServer(overrides);
  const annie = await signIn(s, TRAINER_EMAIL);
  return { s, annie };
}
/** The phone's side: PUT the bytes to the ticket's URL (the local "storage"). */
async function putBytes(s: Server, url: string, bytes: Uint8Array<ArrayBuffer>, type = 'video/mp4') {
  return s.app.request(new URL(url).pathname, { method: 'PUT', headers: { 'content-type': type }, body: new Blob([bytes]) });
}

describe('upload ticket (trainer only)', () => {
  test('clients get 403, signed-out visitors 401', async () => {
    const { s, annie } = await world();
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const body = { exerciseId: 'goblet-squat', contentType: 'video/mp4', sizeBytes: 1000 };
    expect((await maya.agent.post('/api/videos/uploads', body)).status).toBe(403);
    expect((await s.agent().post('/api/videos/uploads', body)).status).toBe(401);
    expect((await maya.agent.get('/api/videos/usage')).status).toBe(403);
    expect((await maya.agent.call('DELETE', '/api/exercises/goblet-squat/video', {})).status).toBe(403);
    expect((await annie.post('/api/videos/uploads', body)).status).toBe(201);
  });
  test('wrong type, too large and over the quota are refused before anything uploads', async () => {
    const { annie } = await world({ videoQuotaBytes: 5_000, videoMaxFileBytes: 4_000 });
    const start = (contentType: string, sizeBytes: number) => annie.post('/api/videos/uploads', { exerciseId: 'goblet-squat', contentType, sizeBytes });
    expect(await start('video/webm', 100)).toMatchObject({ status: 415, body: { code: 'wrong-type' } });
    expect(await start('image/jpeg', 100)).toMatchObject({ status: 415 });
    expect(await start('video/mp4', 4_001)).toMatchObject({ status: 413, body: { code: 'too-large' } });
    expect((await start('video/quicktime', 4_000)).status).toBe(201); // an iPhone .mov is fine
    expect((await annie.post('/api/videos/uploads', { exerciseId: 'no-such-move', contentType: 'video/mp4', sizeBytes: 10 })).status).toBe(404);
  });
});

describe('upload, replace, remove', () => {
  test('the full cycle; replaced files are kept and still count towards the quota', async () => {
    const { s, annie } = await world({ videoQuotaBytes: 5_000 });
    const upload = async (n: number) => {
      const t = await annie.post('/api/videos/uploads', { exerciseId: 'goblet-squat', contentType: 'video/mp4', sizeBytes: n });
      expect(t.status).toBe(201);
      expect(t.body.target.driver).toBe('local');
      expect((await putBytes(s, t.body.target.url, MP4(n))).status).toBe(200);
      return annie.post(`/api/videos/uploads/${t.body.uploadId}/complete`, { durationSec: 12.5 });
    };
    const first = await upload(2_000);
    expect(first.status).toBe(200);
    expect(first.body.exercise.video).toMatchObject({ contentType: 'video/mp4', sizeBytes: 2_000, durationSec: 12.5 });
    expect(first.body.exercise.video.url).toMatch(/\/api\/dev\/files\/videos\/goblet-squat\/[A-Za-z0-9_-]{22}\.mp4$/); // unguessable
    expect(first.body.usage.usedBytes).toBe(2_000);

    const second = await upload(2_500);
    expect(second.body.exercise.video.sizeBytes).toBe(2_500);
    expect(second.body.usage.usedBytes).toBe(4_500); // the first file is kept
    expect((await s.app.request(new URL(first.body.exercise.video.url).pathname)).status).toBe(200); // still served

    // Over the quota now: 4,500 + 1,000 > 5,000.
    const full = await annie.post('/api/videos/uploads', { exerciseId: 'curl', contentType: 'video/mp4', sizeBytes: 1_000 });
    expect(full).toMatchObject({ status: 413, body: { code: 'over-quota', error: STORAGE_FULL_MESSAGE } });

    const removed = await annie.call('DELETE', '/api/exercises/goblet-squat/video', {});
    expect(removed.body.exercise.video).toBeUndefined();
    expect((await s.app.request(new URL(second.body.exercise.video.url).pathname)).status).toBe(200); // file kept
    const bank = (await annie.get('/api/exercises')).body as { id: string; video?: unknown }[];
    expect(bank.find((e) => e.id === 'goblet-squat')!.video).toBeUndefined();
  });

  test('the storage only accepts what the ticket allows, once', async () => {
    const { s, annie } = await world();
    const t = (await annie.post('/api/videos/uploads', { exerciseId: 'curl', contentType: 'video/mp4', sizeBytes: 100 })).body;
    expect((await putBytes(s, t.target.url, MP4(100), 'video/quicktime')).status).toBe(415);
    expect((await putBytes(s, t.target.url, MP4(101))).status).toBe(413);
    expect((await annie.post(`/api/videos/uploads/${t.uploadId}/complete`, {})).status).toBe(404); // nothing arrived yet
    expect((await putBytes(s, t.target.url, MP4(100))).status).toBe(200);
    expect((await putBytes(s, t.target.url, MP4(100))).status).toBe(404); // a ticket works once
    expect((await annie.post(`/api/videos/uploads/${t.uploadId}/complete`, {})).status).toBe(200);
    expect((await annie.post(`/api/videos/uploads/${t.uploadId}/complete`, {})).status).toBe(404);
  });

  test('videos are served with Range (Safari needs it to play)', async () => {
    const { s, annie } = await world();
    const t = (await annie.post('/api/videos/uploads', { exerciseId: 'curl', contentType: 'video/mp4', sizeBytes: 1000 })).body;
    await putBytes(s, t.target.url, MP4(1000));
    const url = (await annie.post(`/api/videos/uploads/${t.uploadId}/complete`, {})).body.exercise.video.url;
    const res = await s.app.request(new URL(url).pathname, { headers: { range: 'bytes=0-99' } });
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 0-99/1000');
    expect((await res.arrayBuffer()).byteLength).toBe(100);
  });

  test('a published snapshot keeps its video after Annie replaces it', async () => {
    const { s, annie } = await world();
    const up = async (n: number) => {
      const t = (await annie.post('/api/videos/uploads', { exerciseId: 'goblet-squat', contentType: 'video/mp4', sizeBytes: n })).body;
      await putBytes(s, t.target.url, MP4(n));
      return (await annie.post(`/api/videos/uploads/${t.uploadId}/complete`, {})).body.exercise.video.url as string;
    };
    const firstUrl = await up(500);
    const { exampleFrom } = await import('../shared/templates');
    const w = { ...exampleFrom('3x3')!, id: 'w_vid' };
    await annie.put('/api/workouts/w_vid', w);
    const pub = (await annie.post('/api/workouts/w_vid/publish', { audience: { type: 'class' }, date: '2026-12-08', idempotencyKey: 'vid-1' })).body;
    expect(pub.snapshot.sections[0].moves[0].video.url).toBe(firstUrl);
    await up(600);
    const again = (await annie.get(`/api/publications/${pub.id}`)).body;
    expect(again.snapshot.sections[0].moves[0].video.url).toBe(firstUrl);
    expect((await s.app.request(new URL(firstUrl).pathname)).status).toBe(200);
  });
});
