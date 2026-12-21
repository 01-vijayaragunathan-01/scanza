import {
  FEEDBACK_IMPROVE,
  FEEDBACK_LIKED,
  type CreateFeedbackInput,
  type FeedbackDto,
  type FeedbackSummaryDto,
  type ListFeedbackQuery,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { istDateString } from '../../utils/time';
import { publicRestaurantId } from '../restaurants/restaurants.service';

/** Guest feedback (SCANZAA.md Prompt 32). Anonymous: nothing that identifies a guest is stored. */

const IST_MS = 5.5 * 3_600_000;
/** Start of an IST calendar day, as a UTC instant. */
const istStart = (ymd: string) => new Date(new Date(`${ymd}T00:00:00.000Z`).getTime() - IST_MS);
const addDays = (ymd: string, n: number) =>
  new Date(new Date(`${ymd}T00:00:00.000Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

export async function submitFeedback(
  slug: string,
  input: CreateFeedbackInput,
): Promise<{ ok: true }> {
  const restaurantId = await publicRestaurantId(slug);
  // A filled hidden field means a bot: answer as usual, keep nothing.
  if (input.website) {
    logger.info({ restaurantId }, 'Feedback honeypot filled; dropped');
    return { ok: true };
  }
  const row = await prisma.feedback.create({
    data: {
      restaurantId,
      overall: input.overall,
      food: input.food ?? null,
      service: input.service ?? null,
      cleanliness: input.cleanliness ?? null,
      liked: [...new Set(input.liked)],
      improve: [...new Set(input.improve)],
      comment: input.comment || null,
      tableLabel: input.tableLabel || null,
    },
    select: { id: true },
  });
  logger.debug({ restaurantId, id: row.id }, 'Feedback received');
  return { ok: true };
}

const toDto = (f: Prisma.FeedbackGetPayload<object>): FeedbackDto => ({
  id: f.id,
  overall: f.overall,
  food: f.food,
  service: f.service,
  cleanliness: f.cleanliness,
  liked: f.liked,
  improve: f.improve,
  comment: f.comment,
  tableLabel: f.tableLabel,
  createdAt: f.createdAt.toISOString(),
});

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};

/** The list (newest first, filtered and paged) and a summary of the whole date range. */
export async function listFeedback(restaurantId: string, q: ListFeedbackQuery) {
  const to = q.to ?? istDateString();
  const from = q.from ?? addDays(to, -29);
  const range: Prisma.FeedbackWhereInput = {
    restaurantId,
    createdAt: { gte: istStart(from), lt: istStart(addDays(to, 1)) },
  };
  const where: Prisma.FeedbackWhereInput = {
    ...range,
    ...(q.stars ? { overall: q.stars } : {}),
    ...(q.withComment ? { comment: { not: null } } : {}),
  };
  const [rows, total, all] = await Promise.all([
    prisma.feedback.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.feedback.count({ where }),
    // The summary covers the whole range (filters only narrow the list). Capped for very busy places.
    prisma.feedback.findMany({
      where: range,
      select: {
        overall: true,
        food: true,
        service: true,
        cleanliness: true,
        liked: true,
        improve: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10_000,
    }),
  ]);

  const distribution: FeedbackSummaryDto['distribution'] = [0, 0, 0, 0, 0];
  for (const f of all) distribution[f.overall - 1]! += 1;
  const tally = (labels: readonly string[], pick: (f: (typeof all)[number]) => string[]) =>
    labels
      .map((label) => ({ label, count: all.filter((f) => pick(f).includes(label)).length }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);
  const byDay = new Map<string, number[]>();
  for (const f of all) {
    const day = istDateString(f.createdAt);
    byDay.set(day, [...(byDay.get(day) ?? []), f.overall]);
  }
  const summary: FeedbackSummaryDto = {
    count: all.length,
    overall: avg(all.map((f) => f.overall)),
    food: avg(all.map((f) => f.food)),
    service: avg(all.map((f) => f.service)),
    cleanliness: avg(all.map((f) => f.cleanliness)),
    distribution,
    liked: tally(FEEDBACK_LIKED, (f) => f.liked),
    improve: tally(FEEDBACK_IMPROVE, (f) => f.improve),
    trend: [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, xs]) => ({ date, count: xs.length, average: avg(xs) ?? 0 })),
  };
  return {
    items: rows.map(toDto),
    summary,
    meta: {
      page: q.page,
      limit: q.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    },
    range: { from, to },
  };
}
