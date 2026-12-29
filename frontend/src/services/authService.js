import { apiClient } from './api.js';

export async function checkBackendHealth() {
  const response = await apiClient.get('/api/health');
  return response.data;
}

export async function registerUser({ fullName, email, password }) {
  const response = await apiClient.post('/api/auth/register', {
    full_name: fullName,
    email,
    password,
  });
  return response.data;
}

export async function loginUser({ email, password }) {
  const response = await apiClient.post('/api/auth/login', {
    email,
    password,
  });
  return response.data;
}

export async function fetchCurrentUser() {
  const response = await apiClient.get('/api/auth/me');
  return response.data;
}
