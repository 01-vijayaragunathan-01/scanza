import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  CreatePlatformUserInput,
  ListPlatformUsersQuery,
  UpdatePlatformUserInput,
} from './users.schema';
import * as usersService from './users.service';

const idOf = (req: Request) => req.params.id as string;

export async function list(req: Request, res: Response) {
  const { items, meta } = await usersService.listUsers(
    req.query as unknown as ListPlatformUsersQuery,
  );
  ok(res, items, 200, meta);
}

export async function get(req: Request, res: Response) {
  ok(res, await usersService.getUser(idOf(req)));
}

export async function create(req: Request, res: Response) {
  ok(res, await usersService.createUser(req, req.body as CreatePlatformUserInput), 201);
}

export async function update(req: Request, res: Response) {
  ok(res, await usersService.updateUser(req, idOf(req), req.body as UpdatePlatformUserInput));
}

export async function resetPassword(req: Request, res: Response) {
  ok(res, await usersService.resetPassword(req, idOf(req)));
}

export async function remove(req: Request, res: Response) {
  await usersService.deleteUser(req, idOf(req));
  ok(res, null);
}
