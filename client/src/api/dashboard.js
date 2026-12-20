import { apiRequest } from './client.js';

export function fetchDashboardApi() {
  return apiRequest('/dashboard');
}
