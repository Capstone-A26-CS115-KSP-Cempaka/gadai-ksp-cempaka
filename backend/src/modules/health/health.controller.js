import { checkHealth } from './health.service.js';

export async function getHealth(_req, res, next) {
  try {
    const result = await checkHealth();
    res.json(result);
  } catch (err) {
    next(err);
  }
}
