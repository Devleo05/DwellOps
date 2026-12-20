import { apiRequest } from './client.js';

export function registerApi(payload) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginApi(payload) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchMeApi() {
  return apiRequest('/auth/me');
}
