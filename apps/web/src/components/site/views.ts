'use client';

import { MAX_VIEW_BATCH } from '@scanzaa/shared';
import { publicEnv } from '@/lib/env';

/**
 * Dish views for the Super Admin's insights (SCANZAA.md Prompt 33). Opening a dish adds it to a small queue that is
 * sent a few seconds later, or when the guest leaves the page. Anonymous: no cookies, nothing about the guest.
 * The same dish opened again within a minute counts once.
 */
const SEND_AFTER_MS = 4000;
const SAME_DISH_MS = 60_000;

let queue: string[] = [];
let slugOf = '';
let timer: ReturnType<typeof setTimeout> | null = null;
const lastSeen = new Map<string, number>();

function send() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (queue.length === 0 || !slugOf) return;
  const batch = queue.slice(0, MAX_VIEW_BATCH);
  queue = queue.slice(MAX_VIEW_BATCH);
  // keepalive: still delivered when the page is closing.
  void fetch(`${publicEnv.apiUrl}/public/restaurants/${encodeURIComponent(slugOf)}/views`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dishIds: batch }),
    credentials: 'omit',
    keepalive: true,
  }).catch(() => undefined); // counting must never get in the guest's way
  if (queue.length) timer = setTimeout(send, SEND_AFTER_MS);
}

let listening = false;
export function recordDishView(slug: string, dishId: string) {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - (lastSeen.get(dishId) ?? 0) < SAME_DISH_MS) return;
  lastSeen.set(dishId, now);
  if (slugOf && slugOf !== slug) send();
  slugOf = slug;
  queue.push(dishId);
  if (!listening) {
    listening = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') send();
    });
  }
  if (queue.length >= MAX_VIEW_BATCH) send();
  else if (!timer) timer = setTimeout(send, SEND_AFTER_MS);
}
