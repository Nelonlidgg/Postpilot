
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';

import { AppShell } from '@/components/app-shell';
import { ApiError, apiRequest } from '@/lib/api-client';

import type { User, Workspace } from '@/lib/types';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  const session = useQuery({
    queryKey: ['current-user'],
    queryFn: async () => {
      const data = await apiRequest<User | { user: User }>(
        '/api/backend/auth/me',
      );

      return 'user' in data ? data.user : data;
    },
    retry: false,
  });

  const workspaces = useQuery({
    queryKey: ['workspaces'],
    queryFn: () =>
      apiRequest<Workspace[]>('/api/backend/workspaces'),
    enabled: session.isSuccess,
    retry: false,
  });

  useEffect(() => {
    if (
      session.error instanceof ApiError &&
      session.error.status === 401
    ) {
      router.replace('/login');
    }
  }, [session.error, router]);

  if (session.isPending || (session.isSuccess && workspaces.isPending)) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f8fa]">
        <p className="text-sm text-[#737986]">
          Preparing your PostPilot workspace...
        </p>
      </div>
    );
  }

  if (session.isError || workspaces.isError) {
    const error = session.isError
      ? session.error
      : workspaces.error;

    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f8fa] p-6">
        <div className="panel w-full max-w-md text-center">
          <h1 className="text-xl font-semibold">
            We couldn&apos;t load your workspace
          </h1>

          <p className="mt-3 text-sm text-[#737986]">
            {error instanceof Error
              ? error.message
              : 'Please check your connection and try again.'}
          </p>

          <button
            className="btn-primary mt-5"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      user={session.data}
      workspaces={workspaces.data ?? []}
    >
      {children}
    </AppShell>
  );
}
