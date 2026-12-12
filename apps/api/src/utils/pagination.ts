import type { PaginationMeta, PaginationQuery } from '@scanzaa/shared';

/** Prisma skip/take for ?page=&limit= (limit already capped at 100 by the schema). */
export function pageArgs({ page, limit }: PaginationQuery) {
  return { skip: (page - 1) * limit, take: limit };
}

export function pageMeta({ page, limit }: PaginationQuery, total: number): PaginationMeta {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
