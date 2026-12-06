import { Router } from 'express';
import { getHealth } from './health.controller';

export const healthRoutes: Router = Router();

healthRoutes.get('/', getHealth);
