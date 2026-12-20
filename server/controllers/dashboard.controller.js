import { getDashboardStats } from '../services/dashboard.service.js';

export async function getDashboard(_req, res, next) {
  try {
    const stats = await getDashboardStats();
    res.status(200).json(stats);
  } catch (error) {
    next(error);
  }
}
