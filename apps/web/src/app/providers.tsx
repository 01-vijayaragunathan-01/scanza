'use client';

import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { makeQueryClient } from '@/lib/query';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';
import { ToastLayer } from '@/components/ui/ToastLayer';

/** Client-side providers for every page (platform, dashboards and tenant sites). */
export function Providers({ children }: { children: ReactNode }) {
  // One QueryClient per browser tab (not module-level: avoids sharing a cache between server requests).
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <ConfirmProvider>{children}</ConfirmProvider>
      <ToastLayer>
        <Toaster
          position="top-center"
          gutter={10}
          toastOptions={{
            duration: 4000,
            className: 'font-sans',
            style: {
              background: 'var(--color-background)',
              color: 'var(--color-ink)',
              border: '1px solid var(--color-line)',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-pop)',
              padding: '10px 14px',
              fontSize: '14px',
              maxWidth: '420px',
            },
            success: { iconTheme: { primary: '#00806f', secondary: '#ffffff' } },
            error: {
              duration: 6000,
              style: { border: '1px solid rgb(220 38 38 / 0.35)' },
              iconTheme: { primary: '#dc2626', secondary: '#ffffff' },
            },
            loading: { iconTheme: { primary: '#00b09a', secondary: '#c2fff4' } },
          }}
        />
      </ToastLayer>
    </QueryClientProvider>
  );
}
