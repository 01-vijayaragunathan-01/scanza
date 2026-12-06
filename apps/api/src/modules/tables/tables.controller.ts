import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  BulkCreateTablesInput,
  CreateTableInput,
  ListTablesQuery,
  QrSheetQuery,
  TableQrQuery,
  UpdateTableInput,
} from './tables.schema';
import * as service from './tables.service';

const rid = (req: Request) => req.params.rid as string;
const id = (req: Request) => req.params.id as string;

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.listTables(
    rid(req),
    req.query as unknown as ListTablesQuery,
  );
  ok(res, items, 200, meta);
}
export async function create(req: Request, res: Response) {
  ok(res, await service.createTable(req, rid(req), req.body as CreateTableInput), 201);
}
export async function bulkCreate(req: Request, res: Response) {
  ok(res, await service.bulkCreateTables(req, rid(req), req.body as BulkCreateTablesInput), 201);
}
export async function update(req: Request, res: Response) {
  ok(res, await service.updateTable(req, rid(req), id(req), req.body as UpdateTableInput));
}
export async function remove(req: Request, res: Response) {
  ok(res, await service.deleteTable(req, rid(req), id(req)));
}
export async function regenerateQr(req: Request, res: Response) {
  ok(res, await service.regenerateQr(req, rid(req), id(req)));
}

function sendFile(
  res: Response,
  type: string,
  fileName: string,
  body: Buffer | string,
  download: boolean,
) {
  res.type(type);
  // The token can be regenerated, so never let a stale QR be cached.
  res.set('Cache-Control', 'private, no-cache');
  res.set('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${fileName}"`);
  res.send(body);
}

export const qrImage = (format: 'png' | 'svg') => async (req: Request, res: Response) => {
  const { download } = req.query as unknown as TableQrQuery;
  const { fileName, body } = await service.tableQr(rid(req), id(req), format);
  sendFile(res, format === 'png' ? 'png' : 'image/svg+xml', fileName, body, download ?? false);
};

export async function qrSheet(req: Request, res: Response) {
  const { ids } = req.query as unknown as QrSheetQuery;
  const { fileName, body } = await service.qrSheet(rid(req), ids);
  sendFile(res, 'pdf', fileName, body, true);
}

export async function scan(req: Request, res: Response) {
  res.set('Cache-Control', 'no-store');
  ok(res, await service.scanTable(req.params.qrToken as string));
}
