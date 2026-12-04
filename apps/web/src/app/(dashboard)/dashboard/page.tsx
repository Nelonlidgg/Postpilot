
'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';

import {
  ArrowRight,
  CalendarDays,
  FolderKanban,
  Plus,
  Sparkles,
  UsersRound,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';
import type { Workspace } from '@/lib/types';

export default function DashboardPage() {
  const router = useRouter();

  const workspaces = useQuery({
    queryKey: ['workspaces'],
    queryFn: () =>
      apiRequest<Workspace[]>('/api/backend/workspaces'),
    retry: false,
  });

  useEffect(() => {
    if (
      workspaces.isSuccess &&
      workspaces.data.length === 0
    ) {
      router.replace('/setup');
    }
  }, [workspaces.isSuccess, workspaces.data, router]);

  if (workspaces.isPending) {
    return (
      <p className="py-20 text-center text-sm text-[#737986]">
        Loading your dashboard...
      </p>
    );
  }

  if (workspaces.isError) {
    return (
      <div className="panel">
        <h1 className="text-xl font-semibold">
          We couldn&apos;t load your workspaces
        </h1>

        <p className="mt-2 text-sm text-red-600">
          {workspaces.error.message}
        </p>

        <button
          className="btn-primary mt-5"
          onClick={() => workspaces.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (workspaces.data.length === 0) {
    return (
      <p className="py-20 text-center text-sm text-[#737986]">
        Taking you to workspace setup...
      </p>
    );
  }

  const owned = workspaces.data.filter(
    (workspace) => workspace.role === 'OWNER',
  ).length;

  return (
    <div className="space-y-7">
      <section className="flex flex-wrap items-center justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[.15em] text-[#f47a4c]">
            YOUR OVERVIEW
          </p>

          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#202532] sm:text-4xl">
            Your creative command center.
          </h1>

          <p className="mt-3 text-sm text-[#737986]">
            Everything you need to organize your teams
            and prepare your content workflow.
          </p>
        </div>

        <Link href="/workspaces" className="btn-primary">
          <Plus size={17} />
          Manage workspaces
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="panel">
          <FolderKanban size={21} className="text-[#f47a4c]" />
          <p className="mt-5 text-3xl font-semibold">
            {workspaces.data.length}
          </p>
          <p className="mt-1 text-sm text-[#737986]">
            Your workspaces
          </p>
        </div>

        <div className="panel">
          <UsersRound size={21} className="text-[#f47a4c]" />
          <p className="mt-5 text-3xl font-semibold">
            {owned}
          </p>
          <p className="mt-1 text-sm text-[#737986]">
            Workspaces you own
          </p>
        </div>

        <div className="panel sm:col-span-2 xl:col-span-1">
          <CalendarDays size={21} className="text-[#f47a4c]" />
          <p className="mt-5 text-lg font-semibold">
            Content scheduling
          </p>
          <p className="mt-1 text-sm text-[#737986]">
            Coming in a later phase
          </p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <div className="panel">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">
                Your workspaces
              </h2>

              <p className="mt-1 text-sm text-[#737986]">
                Pick up where your team left off.
              </p>
            </div>

            <Link
              href="/workspaces"
              className="text-sm font-semibold text-[#e96e44]"
            >
              View all
            </Link>
          </div>

          <div className="mt-5 divide-y divide-[#ececf0]">
            {workspaces.data.map((workspace) => (
              <Link
                key={workspace.id}
                href={`/workspaces?workspace=${workspace.id}`}
                className="flex items-center justify-between gap-4 py-4 hover:bg-[#fafafa]"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#fff0e9] text-lg font-bold text-[#f47a4c]">
                    {workspace.name[0]?.toUpperCase()}
                  </div>

                  <div>
                    <h3 className="font-semibold">
                      {workspace.name}
                    </h3>

                    <p className="mt-1 text-xs text-[#737986]">
                      {workspace.role.toLowerCase()}
                    </p>
                  </div>
                </div>

                <ArrowRight
                  size={18}
                  className="shrink-0 text-[#a6abb5]"
                />
              </Link>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-[20px] border border-[#2d3445] bg-[#182033] p-6 text-white">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f47a4c]/20">
            <Sparkles size={23} className="text-[#ff9873]" />
          </div>

          <h2 className="mt-6 text-2xl font-semibold">
            Create together.
            <span className="block text-[#ff9873]">
              Stay organized.
            </span>
          </h2>

          <p className="mt-4 text-sm leading-7 text-white/60">
            Set up your team, manage access, and build
            the foundation for your publishing workflow.
          </p>

          <Link
            href="/workspaces"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-[#202532]"
          >
            Open workspace settings
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="panel">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">
              Publishing calendar
            </h2>

            <p className="mt-1 text-sm text-[#737986]">
              Your scheduled content will appear here.
            </p>
          </div>

          <span className="rounded-full bg-[#fff0e9] px-3 py-2 text-xs font-semibold text-[#e96e44]">
            Coming soon
          </span>
        </div>

        <div className="mt-6 grid grid-cols-7 gap-2">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(
            (day, index) => (
              <div
                key={`${day}-${index}`}
                className="text-center text-xs font-medium text-[#8d95a3]"
              >
                {day}
              </div>
            ),
          )}

          {Array.from({ length: 28 }, (_, index) => (
            <div
              key={index}
              className="flex aspect-square items-start rounded-lg border border-[#edeef1] bg-[#fcfcfd] p-2 text-xs text-[#b1b6bf]"
            >
              {index + 1}
            </div>
          ))}
        </div>

        <p className="mt-4 text-xs text-[#969da9]">
          Visual preview only. Scheduling will be enabled
          in a later phase.
        </p>
      </section>
    </div>
  );
}
