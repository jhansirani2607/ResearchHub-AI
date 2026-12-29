import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8001';

export const AUTH_TOKEN_STORAGE_KEY = 'researchhub_access_token';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

/**
 * Shared Axios instance for all FastAPI backend calls.
 * Automatically attaches the JWT Bearer token when present.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  try {
    const token = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore storage access errors
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const statusCode = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/api/auth/login') ||
      requestUrl.includes('/api/auth/register');

    if (statusCode === 401 && !isAuthAttempt && unauthorizedHandler) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error) {
  if (error?.response?.data?.detail) {
    const detail = error.response.data.detail;
    if (Array.isArray(detail)) {
      return detail.map((item) => item.msg || String(item)).join(' ');
    }
    return String(detail);
  }
  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out while waiting for the backend server.';
  }
  if (error?.message === 'Network Error') {
    return `Cannot reach the backend server at ${API_BASE_URL}. Start FastAPI with uvicorn to connect.`;
  }
  return error?.message || 'An unexpected error occurred while contacting the API.';
}
