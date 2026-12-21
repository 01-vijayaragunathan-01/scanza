import { z } from 'zod';

/**
 * Guest feedback (SCANZAA.md Prompt 32): anonymous. No name, phone, email or address is asked for or kept; the
 * table number is optional. Owner, Manager and the Scanzaa team read it on the Feedback page.
 */

export const FEEDBACK_LIKED = [
  'Delicious food',
  'Quick service',
  'Polite staff',
  'Clean & hygienic',
  'Cozy ambience',
  'Great beverages',
  'Fresh ingredients',
  'Fair pricing',
] as const;
export const FEEDBACK_IMPROVE = [
  'Wait time',
  'Seating comfort',
  'Portion size',
  'Music / noise',
  'Menu variety',
  'Taste',
  'Cleanliness',
  'Staff behaviour',
] as const;
export const FEEDBACK_AREAS = ['food', 'service', 'cleanliness'] as const;
export type FeedbackArea = (typeof FEEDBACK_AREAS)[number];
export const FEEDBACK_AREA_LABEL: Record<FeedbackArea, string> = {
  food: 'Food taste & quality',
  service: 'Staff & service speed',
  cleanliness: 'Cleanliness & ambience',
};
export const RATING_WORD = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const;
export const FEEDBACK_COMMENT_MAX = 1000;

const stars = z.number().int().min(1, 'Pick 1 to 5 stars').max(5);

/** POST /public/restaurants/:slug/feedback */
export const createFeedbackSchema = z.object({
  overall: stars,
  food: stars.optional(),
  service: stars.optional(),
  cleanliness: stars.optional(),
  liked: z.array(z.enum(FEEDBACK_LIKED)).max(FEEDBACK_LIKED.length).default([]),
  improve: z.array(z.enum(FEEDBACK_IMPROVE)).max(FEEDBACK_IMPROVE.length).default([]),
  comment: z.string().trim().max(FEEDBACK_COMMENT_MAX).optional(),
  tableLabel: z.string().trim().max(30).optional(),
  /** Left empty by people; filled in by form-filling bots (the entry is then quietly dropped). */
  website: z.string().max(200).optional(),
});
export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;

/** A real calendar day ("2026-13-01" is refused, not turned into an error later). */
const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((v) => {
    const t = Date.parse(`${v}T00:00:00Z`);
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
  }, 'Not a real date');
/** GET /restaurants/:rid/feedback */
export const listFeedbackQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  /** IST calendar days, inclusive. */
  from: ymd.optional(),
  to: ymd.optional(),
  /** Only this overall rating (e.g. 1 to read the complaints). */
  stars: z.coerce.number().int().min(1).max(5).optional(),
  /** Only those with a written comment. */
  withComment: z.stringbool().optional(),
});
export type ListFeedbackQuery = z.infer<typeof listFeedbackQuerySchema>;

export type FeedbackDto = {
  id: string;
  overall: number;
  food: number | null;
  service: number | null;
  cleanliness: number | null;
  liked: string[];
  improve: string[];
  comment: string | null;
  tableLabel: string | null;
  createdAt: string;
};

export type FeedbackSummaryDto = {
  count: number;
  /** Averages to one decimal (null with no ratings). */
  overall: number | null;
  food: number | null;
  service: number | null;
  cleanliness: number | null;
  /** How many gave 1…5 stars overall (index 0 = 1 star). */
  distribution: [number, number, number, number, number];
  liked: { label: string; count: number }[];
  improve: { label: string; count: number }[];
  /** Per IST day in the range (or the last 30 days): count and average overall. */
  trend: { date: string; count: number; average: number }[];
};
