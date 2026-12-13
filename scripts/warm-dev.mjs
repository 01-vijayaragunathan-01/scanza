// Dev only: after `npm run dev` starts, open every page once in the background so Next.js (Turbopack) compiles
// them before you click them. Without this, the first visit to each page after a restart waits for its compile
// (up to a minute on Windows). Requests are anonymous: protected pages just redirect, but they still get compiled.
// Skip with WARM=0. Runs inside `concurrently -k`, so it stays alive (idle) once done instead of exiting.
import http from 'node:http';

// Stay alive without an unsettled top-level await (Node warns about those on Ctrl-C).
const idle = () => setInterval(() => {}, 1 << 30);

if (process.env.WARM === '0') {
  console.log('[warm] skipped (WARM=0)');
  idle();
} else {
  await warm();
}

async function warm() {
  const port = Number(process.env.WARM_PORT ?? 3000);
  const appHost = process.env.WARM_APP_HOST ?? `app.localhost:${port}`;
  const rootHost = process.env.WARM_ROOT_HOST ?? `localhost:${port}`;
  const tenantHost = `warm-up.${rootHost}`; // any slug: compiles the restaurant-site routes (answers 404)

  const r = (id) => `/r/${id}`;
  const pages = [
    [rootHost, '/'],
    [appHost, '/login'],
    [appHost, '/dashboard'],
    [appHost, '/dashboard/restaurants'],
    [appHost, '/dashboard/leads'],
    [appHost, '/dashboard/team'],
    [appHost, '/dashboard/activity'],
    [appHost, '/dashboard/restaurants/new'],
    [appHost, '/dashboard/restaurants/warm-up'],
    [appHost, '/dashboard/restaurants/warm-up/edit'],
    [appHost, '/select-restaurant'],
    [appHost, '/account'],
    [appHost, '/change-password'],
    [appHost, '/refresh'],
    [appHost, r('warm-up')],
    [appHost, `${r('warm-up')}/orders`],
    [appHost, `${r('warm-up')}/kitchen`],
    [appHost, `${r('warm-up')}/waiter`],
    [appHost, `${r('warm-up')}/waiter/orders`],
    [appHost, `${r('warm-up')}/menu`],
    [appHost, `${r('warm-up')}/tables`],
    [appHost, `${r('warm-up')}/staff`],
    [appHost, `${r('warm-up')}/website`],
    [appHost, `${r('warm-up')}/settings`],
    [tenantHost, '/'],
    [tenantHost, '/menu'],
  ];

  const get = (host, path, timeoutMs) =>
    new Promise((resolve) => {
      const req = http.get({ host: '127.0.0.1', port, path, headers: { host } }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      });
      req.setTimeout(timeoutMs, () => req.destroy());
      req.on('error', () => resolve(0));
    });

  // Wait for the dev server (up to 5 minutes).
  const waitStart = Date.now();
  while ((await get(rootHost, '/api/v1/health', 3000)) === 0) {
    if (Date.now() - waitStart > 300_000) {
      console.log('[warm] dev server did not answer; giving up');
      idle();
      return;
    }
    await new Promise((res) => setTimeout(res, 1500));
  }

  const t0 = Date.now();
  let done = 0;
  // Two at a time: quick overall, without starving your own first requests.
  const queue = [...pages];
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        await get(next[0], next[1], 180_000);
        done += 1;
      }
    }),
  );
  console.log(
    `[warm] ${done} pages compiled in ${Math.round((Date.now() - t0) / 1000)}s — clicks are fast now`,
  );
  idle();
}
