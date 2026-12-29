import { apiClient } from './api.js';

/**
 * Uploads one or more PDF files using multipart/form-data with live progress reporting.
 * Requires JWT authentication (attached automatically by apiClient).
 */
export async function uploadPaperFiles(files, onProgress) {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append('files', file);
  });

  const response = await apiClient.post('/api/papers/upload', formData, {
    timeout: 120000,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      if (!onProgress) return;
      const total = progressEvent.total || 0;
      if (total > 0) {
        const percent = Math.min(
          100,
          Math.round((progressEvent.loaded * 100) / total)
        );
        onProgress(percent);
      }
    },
  });

  return response.data;
}

export async function fetchUserUploads(limit = 20) {
  const response = await apiClient.get('/api/papers/uploads', {
    params: { limit },
  });
  return response.data;
}

export async function fetchPaperStatus(paperId) {
  const response = await apiClient.get(`/api/papers/${paperId}/status`);
  return response.data;
}

export async function fetchLibraryPapers(params = {}) {
  const response = await apiClient.get('/api/papers/library', { params });
  return response.data;
}

export async function reprocessPaper(paperId) {
  const response = await apiClient.post(`/api/papers/${paperId}/reprocess`);
  return response.data;
}

export async function deletePaper(paperId) {
  const response = await apiClient.delete(`/api/papers/${paperId}`);
  return response.data;
}

export async function fetchPaperPdfBlob(paperId) {
  const response = await apiClient.get(`/api/papers/${paperId}/file`, {
    responseType: 'blob',
    timeout: 60000,
  });
  return response.data;
}
