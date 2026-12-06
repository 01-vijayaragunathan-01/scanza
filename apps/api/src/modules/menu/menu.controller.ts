import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  CreateCategoryInput,
  CreateDishInput,
  DishAvailabilityInput,
  ListDishesQuery,
  ReorderCategoriesInput,
  ReorderDishesInput,
  UpdateCategoryInput,
  UpdateDishInput,
} from './menu.schema';
import * as service from './menu.service';

const rid = (req: Request) => req.params.rid as string;
const id = (req: Request) => req.params.id as string;

// categories
export async function listCategories(req: Request, res: Response) {
  ok(res, await service.listCategories(rid(req)));
}
export async function createCategory(req: Request, res: Response) {
  ok(res, await service.createCategory(req, rid(req), req.body as CreateCategoryInput), 201);
}
export async function updateCategory(req: Request, res: Response) {
  ok(res, await service.updateCategory(req, rid(req), id(req), req.body as UpdateCategoryInput));
}
export async function deleteCategory(req: Request, res: Response) {
  ok(res, await service.deleteCategory(req, rid(req), id(req)));
}
export async function reorderCategories(req: Request, res: Response) {
  ok(res, await service.reorderCategories(req, rid(req), (req.body as ReorderCategoriesInput).ids));
}

// dishes
export async function listDishes(req: Request, res: Response) {
  const { items, meta } = await service.listDishes(
    rid(req),
    req.query as unknown as ListDishesQuery,
  );
  ok(res, items, 200, meta);
}
export async function createDish(req: Request, res: Response) {
  ok(res, await service.createDish(req, rid(req), req.body as CreateDishInput), 201);
}
export async function updateDish(req: Request, res: Response) {
  ok(res, await service.updateDish(req, rid(req), id(req), req.body as UpdateDishInput));
}
export async function deleteDish(req: Request, res: Response) {
  ok(res, await service.deleteDish(req, rid(req), id(req)));
}
export async function setAvailability(req: Request, res: Response) {
  const { isAvailable } = req.body as DishAvailabilityInput;
  ok(res, await service.setDishAvailability(req, rid(req), id(req), isAvailable));
}
export async function reorderDishes(req: Request, res: Response) {
  const { categoryId, ids } = req.body as ReorderDishesInput;
  ok(res, await service.reorderDishes(req, rid(req), categoryId, ids));
}

// public
export async function publicMenu(req: Request, res: Response) {
  const menu = await service.getPublicMenu(req.params.slug as string);
  // Short cache: sold-out changes should show quickly (live updates arrive with Prompt 11).
  res.set('Cache-Control', 'public, max-age=30, s-maxage=30, stale-while-revalidate=120');
  ok(res, menu);
}
