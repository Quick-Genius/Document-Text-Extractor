import type { AxiosInstance } from 'axios';

const triggerBlobDownload = (data: BlobPart, filename: string) => {
  const url = window.URL.createObjectURL(new Blob([data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

export const exportToCsv = async (api: AxiosInstance) => {
  const response = await api.get('/export/csv', { responseType: 'blob' });
  triggerBlobDownload(response.data, 'docflow-export.csv');
};

export const exportToJson = async (api: AxiosInstance, id: string) => {
  const response = await api.get(`/export/json?documentIds=${id}`, {
    responseType: 'blob',
  });
  triggerBlobDownload(response.data, `docflow-${id.slice(0, 8)}.json`);
};
