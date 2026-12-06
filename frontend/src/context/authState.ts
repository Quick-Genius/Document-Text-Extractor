import { createContext, useContext } from 'react';

export interface AppAuthState {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string;
  getToken: () => Promise<string | null>;
  isClerkEnabled: boolean;
}

export const DEFAULT_DEV_AUTH: AppAuthState = {
  isLoaded: true,
  isSignedIn: true,
  userId: 'dev-user-id',
  getToken: async () => null,
  isClerkEnabled: false,
};

export const AppAuthContext = createContext<AppAuthState>(DEFAULT_DEV_AUTH);

export const RAW_CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

export function isValidClerkPublishableKey(key?: string): key is string {
  if (!key) return false;
  const trimmed = key.trim();
  if (
    trimmed.includes('placeholder') ||
    trimmed.endsWith('...') ||
    trimmed.length < 24
  ) {
    return false;
  }
  return trimmed.startsWith('pk_test_') || trimmed.startsWith('pk_live_');
}

export const CLERK_ENABLED = isValidClerkPublishableKey(RAW_CLERK_KEY);

export function useAppAuth(): AppAuthState {
  return useContext(AppAuthContext);
}
