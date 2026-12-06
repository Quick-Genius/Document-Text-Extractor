import { useQuery } from '@tanstack/react-query';
import {
  getDashboardStats,
  getDocumentById,
  getDocuments,
} from '../services/documentService';
import { useApi } from './useApi';
import type { DocumentFilters } from '../types/document';

export const useDocuments = (filters: DocumentFilters) => {
  const api = useApi();
  return useQuery({
    queryKey: ['documents', filters],
    queryFn: () => getDocuments(api, filters),
    staleTime: 2_000,
    refetchInterval: (query) => {
      const hasInFlight = query.state.data?.documents?.some(
        (d) =>
          d.status === 'PENDING' ||
          d.status === 'QUEUED' ||
          d.status === 'PROCESSING'
      );
      return hasInFlight ? 2_000 : 5_000;
    },
  });
};

export const useDocument = (id: string) => {
  const api = useApi();
  return useQuery({
    queryKey: ['document', id],
    queryFn: () => getDocumentById(api, id),
    enabled: Boolean(id),
    staleTime: 3_000,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'COMPLETED' || status === 'FAILED' || status === 'CANCELLED') {
        return false;
      }
      return 2_500;
    },
    refetchOnWindowFocus: false,
  });
};

export const useDashboardStats = () => {
  const api = useApi();
  return useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => getDashboardStats(api),
    staleTime: 4_000,
    refetchInterval: 5_000,
  });
};
