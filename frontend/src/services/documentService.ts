import type { AxiosInstance } from 'axios';
import { API_URL } from '../hooks/useApi';
import type {
  DashboardStats,
  DocumentFilters,
  DocumentListResponse,
  DocumentRecord,
} from '../types/document';

export const getDashboardStats = async (api: AxiosInstance): Promise<DashboardStats> => {
  const response = await api.get<DashboardStats>('/documents/stats/dashboard');
  return response.data;
};

export const uploadDocuments = async (
  api: AxiosInstance,
  files: File[],
  onProgress?: (progress: number) => void
): Promise<DocumentListResponse> => {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append('files', file);
  });

  const response = await api.post<DocumentListResponse>('/documents/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      const percent = Math.round((progressEvent.loaded * 100) / (progressEvent.total ?? 1));
      onProgress?.(percent);
    },
  });

  return response.data;
};

export const processDocument = async (api: AxiosInstance, documentId: string) => {
  const response = await api.post(`/documents/${documentId}/process`);
  return response.data;
};

export const processDocumentsBatch = async (api: AxiosInstance, documentIds: string[]) => {
  const response = await api.post('/documents/process-batch', { document_ids: documentIds });
  return response.data;
};

export const getDocuments = async (
  api: AxiosInstance,
  filters: DocumentFilters
): Promise<DocumentListResponse> => {
  const params: Record<string, string | number> = {};
  if (filters.status) params.status = filters.status;
  if (filters.search) params.search = filters.search;
  if (filters.sort_by) params.sort_by = filters.sort_by;
  if (filters.order) params.order = filters.order;
  if (filters.page) params.page = filters.page;
  if (filters.limit) params.limit = filters.limit;

  const response = await api.get<DocumentListResponse>('/documents', { params });
  return response.data;
};

export const getDocumentById = async (
  api: AxiosInstance,
  id: string
): Promise<DocumentRecord> => {
  const response = await api.get<DocumentRecord>(`/documents/${id}`);
  return response.data;
};

export const deleteDocument = async (
  api: AxiosInstance,
  id: string,
  permanent = false
) => {
  const response = await api.delete(`/documents/${id}`, { params: { permanent } });
  return response.data;
};

export const updateProcessedData = async (
  api: AxiosInstance,
  id: string,
  data: {
    title?: string;
    category?: string;
    summary?: string;
    keywords?: string[];
    extractedText?: string;
  }
) => {
  const response = await api.put(`/documents/${id}/processed-data`, data);
  return response.data;
};

export const finalizeDocument = async (api: AxiosInstance, id: string) => {
  const response = await api.post(`/documents/${id}/finalize`);
  return response.data;
};

export const cancelDocument = async (api: AxiosInstance, documentId: string) => {
  const response = await api.post(`/documents/${documentId}/cancel`);
  return response.data;
};

export const retryDocument = async (api: AxiosInstance, documentId: string) => {
  const response = await api.post(`/documents/${documentId}/retry`);
  return response.data;
};

export const getDocumentPreviewUrl = (
  documentId: string,
  token?: string | null,
  download = false
): string => {
  const params = new URLSearchParams();
  if (download) params.set('download', 'true');
  if (token) params.set('token', token);
  const query = params.toString();
  return `${API_URL}/documents/${documentId}/preview${query ? `?${query}` : ''}`;
};
