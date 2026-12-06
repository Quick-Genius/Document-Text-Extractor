import axios from 'axios';
import { useMemo } from 'react';
import { useAppAuth } from '../context/authState';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export function useApi() {
  const { getToken } = useAppAuth();

  return useMemo(() => {
    const instance = axios.create({
      baseURL: API_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    instance.interceptors.request.use(async (config) => {
      try {
        const token = await getToken();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      } catch (error) {
        console.error('Failed to get auth token:', error);
      }
      return config;
    });

    return instance;
  }, [getToken]);
}
