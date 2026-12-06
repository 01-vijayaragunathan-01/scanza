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
              background: '#ffffff',
              color: '#0f172a',
              border: '1px solid #a5f3fc',
              borderRadius: '12px',
              boxShadow: '0 10px 30px -10px rgb(8 51 68 / 0.25)',
              padding: '10px 14px',
              fontSize: '14px',
              maxWidth: '420px',
            },
            success: { iconTheme: { primary: '#0e7490', secondary: '#ffffff' } },
            error: {
              duration: 6000,
              style: { border: '1px solid #fecaca' },
              iconTheme: { primary: '#dc2626', secondary: '#ffffff' },
            },
            loading: { iconTheme: { primary: '#0891b2', secondary: '#cffafe' } },
          }}
        />
      </ToastLayer>
    </QueryClientProvider>
  );
}
