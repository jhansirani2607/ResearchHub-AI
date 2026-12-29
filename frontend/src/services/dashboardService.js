import { apiClient } from './api.js';

/**
 * Dashboard API calls backed by FastAPI + MongoDB Atlas.
 * All endpoints require a valid JWT token (attached automatically by apiClient).
 */
export async function fetchDashboardOverview(days = 7) {
  const response = await apiClient.get('/api/dashboard', { params: { days } });
  return response.data;
}

export async function fetchDashboardStats() {
  const response = await apiClient.get('/api/dashboard/stats');
  return response.data;
}

export async function fetchDashboardActivityChart(days = 7) {
  const response = await apiClient.get('/api/dashboard/activity-chart', {
    params: { days },
  });
  return response.data;
}

export async function fetchDashboardRecentPapers(limit = 5) {
  const response = await apiClient.get('/api/dashboard/recent-papers', {
    params: { limit },
  });
  return response.data;
}

export async function fetchDashboardRecentActivities(limit = 8) {
  const response = await apiClient.get('/api/dashboard/recent-activities', {
    params: { limit },
  });
  return response.data;
}
