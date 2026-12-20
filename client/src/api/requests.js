import { apiRequest } from './client.js';

export function listRequestsApi(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const query = search.toString();
  return apiRequest(`/requests${query ? `?${query}` : ''}`);
}

export function getRequestApi(id) {
  return apiRequest(`/requests/${id}`);
}

export function createRequestApi(payload) {
  return apiRequest('/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRequestApi(id, payload) {
  return apiRequest(`/requests/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteRequestApi(id) {
  return apiRequest(`/requests/${id}`, {
    method: 'DELETE',
  });
}

export function updateRequestStatusApi(id, status) {
  return apiRequest(`/requests/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function addCommentApi(id, text) {
  return apiRequest(`/requests/${id}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export function findSimilarRequestsApi(q) {
  const search = new URLSearchParams({ q });
  return apiRequest(`/requests/similar?${search.toString()}`);
}
