import type { Request, Response } from 'express';
import { ok } from '../../utils/response';
import type {
  CreateLeadInput,
  ListLeadsQuery,
  PublicLeadInput,
  UpdateLeadInput,
} from './leads.schema';
import * as leadsService from './leads.service';
import * as requests from './requests.service';
import type { CreateLeadNoteInput, ListRequestsQuery, SaveRequestInput } from '@scanzaa/shared';
import { createPublicLead } from './publicLeads.service';

const idOf = (req: Request) => req.params.id as string;

export async function list(req: Request, res: Response) {
  const { items, meta } = await leadsService.listLeads(
    req.auth!,
    req.query as unknown as ListLeadsQuery,
  );
  ok(res, items, 200, meta);
}

export async function assignees(_req: Request, res: Response) {
  ok(res, await leadsService.listAssignees());
}

export async function get(req: Request, res: Response) {
  ok(res, await leadsService.getLead(req.auth!, idOf(req)));
}

export async function create(req: Request, res: Response) {
  ok(res, await leadsService.createLead(req, req.body as CreateLeadInput), 201);
}

export async function update(req: Request, res: Response) {
  ok(res, await leadsService.updateLead(req, idOf(req), req.body as UpdateLeadInput));
}

export async function convert(req: Request, res: Response) {
  ok(res, await leadsService.convertLead(req.auth!, idOf(req)));
}

/** Landing-page demo request: always the same answer, whether it was saved or quietly dropped. */
export async function createPublic(req: Request, res: Response) {
  await createPublicLead(req.body as PublicLeadInput, req.ip);
  ok(res, { received: true }, 201);
}

// ---------- website requests and notes (Prompt 35) ----------

export async function getRequest(req: Request, res: Response) {
  ok(res, await requests.getRequest(req.auth!, idOf(req)));
}
export async function saveRequest(req: Request, res: Response) {
  ok(res, await requests.saveRequest(req, idOf(req), (req.body as SaveRequestInput).brief));
}
export async function submitRequest(req: Request, res: Response) {
  ok(res, await requests.submitRequest(req, idOf(req)));
}
export async function startRequest(req: Request, res: Response) {
  ok(res, await requests.startRequest(req, idOf(req)));
}
export async function listRequests(req: Request, res: Response) {
  ok(res, await requests.listRequests(req.query as unknown as ListRequestsQuery));
}
export async function listNotes(req: Request, res: Response) {
  ok(res, await requests.listNotes(req.auth!, idOf(req)));
}
export async function addNote(req: Request, res: Response) {
  ok(res, await requests.addNote(req, idOf(req), (req.body as CreateLeadNoteInput).body), 201);
}
export async function addFile(req: Request, res: Response) {
  ok(res, await requests.addFile(req, idOf(req), req.file), 201);
}
