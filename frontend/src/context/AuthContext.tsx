import { useMemo, type ReactNode } from 'react';
import { ClerkProvider, useAuth as useClerkAuth } from '@clerk/clerk-react';
import {
  AppAuthContext,
  CLERK_ENABLED,
  DEFAULT_DEV_AUTH,
  RAW_CLERK_KEY,
} from './authState';
import { useTheme } from './themeState';

function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useClerkAuth();

  return (
    <AppAuthContext.Provider
      value={{
        isLoaded,
        isSignedIn: Boolean(isSignedIn),
        userId: userId ?? '',
        getToken,
        isClerkEnabled: true,
      }}
    >
      {children}
    </AppAuthContext.Provider>
  );
}

export function AppAuthProvider({ children }: { children: ReactNode }) {
  const { isDark } = useTheme();

  const clerkAppearance = useMemo(
    () => ({
      layout: {
        socialButtonsVariant: 'blockButton' as const,
        socialButtonsPlacement: 'top' as const,
      },
      variables: {
        colorPrimary: isDark ? '#0A84FF' : '#111111',
        colorBackground: isDark ? '#141417' : '#FFFFFF',
        colorText: isDark ? '#F5F5F7' : '#111111',
        colorTextSecondary: isDark ? '#A1A1AA' : '#6B7280',
        colorInputBackground: isDark ? '#1C1C21' : '#FAFAFA',
        colorInputText: isDark ? '#F5F5F7' : '#111111',
        colorNeutral: isDark ? '#A1A1AA' : '#6B7280',
        borderRadius: '0.875rem',
      },
      elements: {
        card: isDark
          ? 'bg-[#141417] border border-white/10 shadow-2xl'
          : 'bg-white border border-black/[0.08] shadow-xl',
        headerTitle: isDark ? 'text-[#F5F5F7] font-semibold' : 'text-[#111111] font-semibold',
        headerSubtitle: isDark ? 'text-[#A1A1AA]' : 'text-[#6B7280]',
        // Keep OAuth provider buttons high-contrast white so all brand SVGs remain crisp in both themes
        socialButtonsBlockButton:
          'bg-white hover:bg-zinc-100 text-[#111111] border border-black/10 shadow-2xs font-medium transition-all',
        socialButtonsBlockButtonText: 'text-[#111111] font-medium',
        socialButtonsIconButton:
          'bg-white hover:bg-zinc-100 border border-black/10 text-[#111111] shadow-2xs',
        socialButtonsProviderIcon: 'opacity-100 visible',
        dividerLine: isDark ? 'bg-white/10' : 'bg-black/10',
        dividerText: isDark ? 'text-[#A1A1AA]' : 'text-[#6B7280]',
        formFieldLabel: isDark ? 'text-[#D4D4D8]' : 'text-[#374151]',
        formFieldInput: isDark
          ? 'bg-[#1C1C21] border-white/10 text-[#F5F5F7] placeholder-[#71717A]'
          : 'bg-[#FAFAFA] border-black/10 text-[#111111]',
        formButtonPrimary: isDark
          ? 'bg-[#F5F5F7] hover:bg-white text-[#0A0A0C] font-medium'
          : 'bg-[#111111] hover:bg-[#262626] text-white font-medium',
        footer: isDark ? 'bg-[#111114] border-t border-white/10' : 'bg-[#FAFAFA]',
        footerActionText: isDark ? 'text-[#A1A1AA]' : 'text-[#6B7280]',
        footerActionLink: isDark
          ? 'text-[#0A84FF] hover:text-[#409CFF]'
          : 'text-[#0071E3] hover:text-[#0062C4]',
      },
    }),
    [isDark]
  );

  if (CLERK_ENABLED && RAW_CLERK_KEY) {
    return (
      <ClerkProvider publishableKey={RAW_CLERK_KEY} appearance={clerkAppearance}>
        <ClerkAuthBridge>{children}</ClerkAuthBridge>
      </ClerkProvider>
    );
  }

  return (
    <AppAuthContext.Provider value={DEFAULT_DEV_AUTH}>
      {children}
    </AppAuthContext.Provider>
  );
}
