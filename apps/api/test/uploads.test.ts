import type { PlatformRole } from '@scanzaa/shared';
import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ACCESS_COOKIE } from '../src/config/auth';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/lib/tokens';
import { uploadRoot } from '../src/lib/uploads';
import { addMember, cleanupTestData, createTestRestaurant, createTestUser } from './helpers';

const app = createApp();
const cookie = (userId: string, role: PlatformRole | null = null) =>
  `${ACCESS_COOKIE}=${signAccessToken({ userId, platformRole: role })}`;

let rid: string, owner: string, waiter: string, managerB: string;
const upload = (c: string | null, restaurantId = rid) => {
  const req = request(app).post('/api/v1/uploads/image').query({ restaurantId });
  return c ? req.set('Cookie', c) : req;
};

beforeAll(async () => {
  const a = await createTestUser({ platformRole: 'ADMIN' });
  rid = (await createTestRestaurant(a.id)).id;
  const ridB = (await createTestRestaurant(a.id)).id;
  const o = await createTestUser();
  const w = await createTestUser();
  const mb = await createTestUser();
  await addMember(o.id, rid, 'OWNER');
  await addMember(w.id, rid, 'WAITER');
  await addMember(mb.id, ridB, 'MANAGER');
  owner = cookie(o.id);
  waiter = cookie(w.id);
  managerB = cookie(mb.id);
});

afterAll(async () => {
  expect(uploadRoot()).not.toContain(`${path.sep}apps${path.sep}api${path.sep}uploads`);
  await rm(uploadRoot(), { recursive: true, force: true });
  await cleanupTestData();
  await prisma.$disconnect();
});

describe('POST /uploads/image', () => {
  it('converts to webp, max 1200 px, saves under the restaurant folder and serves it', async () => {
    const png = await sharp({
      create: { width: 2000, height: 1000, channels: 3, background: '#0891b2' },
    })
      .png()
      .toBuffer();
    const res = await upload(owner).attach('file', png, {
      filename: 'hero.png',
      contentType: 'image/png',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ width: 1200, height: 600 });
    const { url } = res.body.data as { url: string };
    expect(url.startsWith(`${env.UPLOAD_PUBLIC_URL}/${rid}/`)).toBe(true);
    expect(url).toMatch(/\.webp$/);

    const file = path.join(uploadRoot(), rid, path.basename(url));
    expect(existsSync(file)).toBe(true);
    // From a buffer: sharp(path) keeps the file open in its cache, which blocks cleanup on Windows.
    expect((await sharp(await readFile(file)).metadata()).format).toBe('webp');
    expect(
      await prisma.activityLog.count({ where: { action: 'upload.image', restaurantId: rid } }),
    ).toBe(1);

    const served = await request(app).get(`/uploads/${rid}/${path.basename(url)}`);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/webp');
    expect(served.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });

  it('does not enlarge small images', async () => {
    const jpg = await sharp({
      create: { width: 300, height: 200, channels: 3, background: '#ffffff' },
    })
      .jpeg()
      .toBuffer();
    const res = await upload(owner).attach('file', jpg, {
      filename: 'a.jpg',
      contentType: 'image/jpeg',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ width: 300, height: 200 });
  });

  it('refuses fakes, wrong types, missing files and files over 2 MB', async () => {
    const fake = await upload(owner).attach('file', Buffer.from('not really a png'), {
      filename: 'x.png',
      contentType: 'image/png',
    });
    expect(fake.status).toBe(400);
    const gif = await upload(owner).attach('file', Buffer.from('GIF89a'), {
      filename: 'x.gif',
      contentType: 'image/gif',
    });
    expect(gif.status).toBe(400);
    expect((await upload(owner)).status).toBe(400);
    const big = await upload(owner).attach('file', Buffer.alloc(2 * 1024 * 1024 + 10, 1), {
      filename: 'big.jpg',
      contentType: 'image/jpeg',
    });
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('checks auth, role and restaurant before reading the body', async () => {
    expect((await upload(null)).status).toBe(401);
    expect((await upload(waiter)).status).toBe(403);
    expect((await upload(managerB)).status).toBe(403);
    expect((await upload(owner, '../../etc')).status).toBe(400);
  });
});
