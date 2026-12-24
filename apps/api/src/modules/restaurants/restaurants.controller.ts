import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  CheckSlugQuery,
  CreateRestaurantInput,
  DeleteRestaurantQuery,
  ListRestaurantsQuery,
  TenantTheme,
  UpdateRestaurantInput,
  UpdateRestaurantStatusInput,
} from './restaurants.schema';
import * as service from './restaurants.service';

const rid = (req: Request) => req.params.rid as string;

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.listRestaurants(
    req.auth!,
    req.query as unknown as ListRestaurantsQuery,
  );
  ok(res, items, 200, meta);
}

export async function checkSlug(req: Request, res: Response) {
  ok(res, await service.checkSlug((req.query as unknown as CheckSlugQuery).slug));
}

export async function create(req: Request, res: Response) {
  ok(res, await service.createRestaurant(req, req.body as CreateRestaurantInput), 201);
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getRestaurant(rid(req)));
}

export async function update(req: Request, res: Response) {
  ok(res, await service.updateRestaurant(req, rid(req), req.body as UpdateRestaurantInput));
}

export async function updateTheme(req: Request, res: Response) {
  ok(res, await service.updateTheme(req, rid(req), req.body as TenantTheme));
}

export async function updateStatus(req: Request, res: Response) {
  ok(res, await service.updateStatus(req, rid(req), req.body as UpdateRestaurantStatusInput));
}

export async function remove(req: Request, res: Response) {
  ok(
    res,
    await service.deleteRestaurant(req, rid(req), req.query as unknown as DeleteRestaurantQuery),
  );
}

/** Public: cacheable by browsers/CDN for a minute, stale-while-revalidate for 5. */
export async function getStaffSite(req: Request, res: Response) {
  ok(res, await service.getStaffSite(req.params.slug as string));
}

export async function getPublic(req: Request, res: Response) {
  const data = await service.getPublicRestaurant(req.params.slug as string);
  res.set('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=300');
  ok(res, data);
}
