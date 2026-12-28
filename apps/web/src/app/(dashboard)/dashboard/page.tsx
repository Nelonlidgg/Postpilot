
'use client';

import {
  useEffect,
  useState,
} from 'react';

import Link from 'next/link';

import { useRouter } from 'next/navigation';

import { useQuery } from '@tanstack/react-query';

import {
  Activity,
  ArrowRight,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FilePenLine,
  FolderKanban,
  Plus,
  RefreshCcw,
  UsersRound,
  AlertCircle,
  Layers3,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';

import {
  PublishingStatusBadge,
} from '@/components/publishing-status';

import type {
  ContentPost,
  ContentStatus,
  Workspace,
} from '@/lib/types';

// ---------------------------------------------
// CONFIGURATION
// ---------------------------------------------

const STATUS_LABELS: Record<
  ContentStatus,
  string
> = {
  DRAFT: 'Drafts',
  SCHEDULED: 'Scheduled',
  PROCESSING: 'Processing',
  SIMULATED: 'Simulated',
  FAILED: 'Failed',
};

const STATUS_COLORS: Record<
  ContentStatus,
  string
> = {
  DRAFT: 'bg-slate-400',
  SCHEDULED: 'bg-orange-400',
  PROCESSING: 'bg-blue-500',
  SIMULATED: 'bg-green-500',
  FAILED: 'bg-red-500',
};

const STATUS_ORDER: ContentStatus[] = [
  'DRAFT',
  'SCHEDULED',
  'PROCESSING',
  'SIMULATED',
  'FAILED',
];

// ---------------------------------------------
// DATE HELPERS
// ---------------------------------------------

function parseDate(
  value: string | null,
): Date | null {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

function formatDate(
  value: string | null,
): string {
  const date = parseDate(value);

  if (!date) return 'Not available';

  return date.toLocaleString(
    undefined,
    {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    },
  );
}

function getActivityDate(
  post: ContentPost,
): Date {
  if (
    post.status === 'SIMULATED' &&
    post.processedAt
  ) {
    return (
      parseDate(post.processedAt) ??
      new Date(post.updatedAt)
    );
  }

  if (
    post.status === 'PROCESSING' &&
    post.lastAttemptAt
  ) {
    return (
      parseDate(post.lastAttemptAt) ??
      new Date(post.updatedAt)
    );
  }

  return new Date(post.updatedAt);
}

// ---------------------------------------------
// DASHBOARD PAGE
// ---------------------------------------------

export default function DashboardPage() {
  const router = useRouter();

  const [
    chosenWorkspaceId,
    setChosenWorkspaceId,
  ] = useState('');

  // -------------------------------------------
  // LOAD WORKSPACES
  // -------------------------------------------

  const workspaces = useQuery({
    queryKey: ['workspaces'],

    queryFn: () =>
      apiRequest<Workspace[]>(
        '/api/backend/workspaces',
      ),

    retry: false,
  });

  useEffect(() => {
    if (
      workspaces.isSuccess &&
      workspaces.data.length === 0
    ) {
      router.replace('/setup');
    }
  }, [
    workspaces.isSuccess,
    workspaces.data,
    router,
  ]);

  const availableWorkspaces =
    workspaces.data ?? [];

  const workspaceId =
    availableWorkspaces.some(
      (workspace) =>
        workspace.id === chosenWorkspaceId,
    )
      ? chosenWorkspaceId
      : (availableWorkspaces[0]?.id ?? '');

  const activeWorkspace =
    availableWorkspaces.find(
      (workspace) =>
        workspace.id === workspaceId,
    );

  // -------------------------------------------
  // LOAD ACTUAL CONTENT RECORDS
  // -------------------------------------------

  const posts = useQuery({
    queryKey: [
      'content',
      workspaceId,
    ],

    enabled: Boolean(workspaceId),

    queryFn: () =>
      apiRequest<ContentPost[]>(
        `/api/backend/content/workspaces/${workspaceId}/posts`,
      ),

    retry: false,

    // Keep active publishing statuses current.
    refetchInterval: (query) => {
      const items = query.state.data;

      return items?.some(
        (post) =>
          post.status === 'SCHEDULED' ||
          post.status === 'PROCESSING',
      )
        ? 10_000
        : false;
    },
  });

  // -------------------------------------------
  // LOADING AND ERROR STATES
  // -------------------------------------------

  if (workspaces.isPending) {
    return (
      <div className="panel">
        Loading your dashboard...
      </div>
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
          type="button"
          className="btn-primary mt-5"
          onClick={() =>
            workspaces.refetch()
          }
        >
          <RefreshCcw size={16} />
          Try again
        </button>
      </div>
    );
  }

  if (availableWorkspaces.length === 0) {
    return (
      <p className="py-20 text-center text-sm text-[#737986]">
        Taking you to workspace setup...
      </p>
    );
  }

  // -------------------------------------------
  // METRICS FROM BACKEND DATA
  // -------------------------------------------

  const allPosts = posts.data ?? [];

  const totalPosts = allPosts.length;

  const countByStatus = (
    status: ContentStatus,
  ) =>
    allPosts.filter(
      (post) => post.status === status,
    ).length;

  const draftCount =
    countByStatus('DRAFT');

  const scheduledCount =
    countByStatus('SCHEDULED');

  const processingCount =
    countByStatus('PROCESSING');

  const simulatedCount =
    countByStatus('SIMULATED');

  const failedCount =
    countByStatus('FAILED');

  const ownedWorkspaces =
    availableWorkspaces.filter(
      (workspace) =>
        workspace.role === 'OWNER',
    ).length;

  const statusBreakdown =
    STATUS_ORDER.map((status) => ({
      status,
      label: STATUS_LABELS[status],
      count: countByStatus(status),
      percentage:
        totalPosts > 0
          ? (countByStatus(status) /
              totalPosts) *
            100
          : 0,
    }));

  // -------------------------------------------
  // UPCOMING SCHEDULED POSTS
  // -------------------------------------------

  const now = new Date();

  const upcomingPosts =
    allPosts
      .filter((post) => {
        if (
          post.status !== 'SCHEDULED'
        ) {
          return false;
        }

        const scheduled =
          parseDate(post.scheduledAt);

        return (
          scheduled !== null &&
          scheduled.getTime() >=
            now.getTime()
        );
      })
      .sort((first, second) => {
        return (
          new Date(
            first.scheduledAt!,
          ).getTime() -
          new Date(
            second.scheduledAt!,
          ).getTime()
        );
      })
      .slice(0, 5);

  // -------------------------------------------
  // RECENT PUBLISHING ACTIVITY
  // -------------------------------------------

  const recentActivity =
    allPosts
      .filter(
        (post) =>
          post.status === 'PROCESSING' ||
          post.status === 'SIMULATED' ||
          post.status === 'FAILED',
      )
      .sort(
        (first, second) =>
          getActivityDate(
            second,
          ).getTime() -
          getActivityDate(
            first,
          ).getTime(),
      )
      .slice(0, 6);

  // -------------------------------------------
  // DASHBOARD METRIC CARDS
  // -------------------------------------------

  const metrics = [
    {
      label: 'Total content',
      value: totalPosts,
      icon: Layers3,
      color: 'text-[#f47a4c]',
      background: 'bg-[#fff0e9]',
    },
    {
      label: 'Drafts',
      value: draftCount,
      icon: FilePenLine,
      color: 'text-slate-600',
      background: 'bg-slate-100',
    },
    {
      label: 'Scheduled',
      value: scheduledCount,
      icon: CalendarClock,
      color: 'text-orange-600',
      background: 'bg-orange-50',
    },
    {
      label: 'Processing',
      value: processingCount,
      icon: Clock3,
      color: 'text-blue-600',
      background: 'bg-blue-50',
    },
    {
      label: 'Simulated',
      value: simulatedCount,
      icon: CheckCircle2,
      color: 'text-green-600',
      background: 'bg-green-50',
    },
    {
      label: 'Failed',
      value: failedCount,
      icon: AlertCircle,
      color: 'text-red-600',
      background: 'bg-red-50',
    },
  ];

  // -------------------------------------------
  // RENDER
  // -------------------------------------------

  return (
    <div className="space-y-7">

      {/* HEADER */}

      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-[#f47a4c]">
            YOUR OVERVIEW
          </p>

          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#202532] sm:text-4xl">
            Your creative command center.
          </h1>

          <p className="mt-3 text-sm text-[#737986]">
            Track content, publishing activity,
            and your team&apos;s workspace.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/content"
            className="btn-primary"
          >
            <Plus size={17} />
            Create content
          </Link>

          <Link
            href="/calendar"
            className="btn-secondary"
          >
            <CalendarDays size={17} />
            Open calendar
          </Link>
        </div>
      </header>

      {/* WORKSPACE SELECTION */}

      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">
              Active workspace
            </h2>

            <p className="mt-1 text-sm text-[#737986]">
              Analytics reflect the selected
              workspace only.
            </p>
          </div>

          <div className="w-full sm:w-[260px]">
            <label
              htmlFor="dashboardWorkspace"
              className="mb-2 block text-xs font-semibold text-[#737986]"
            >
              SELECT WORKSPACE
            </label>

            <select
              id="dashboardWorkspace"
              className="field"
              value={workspaceId}
              onChange={(event) =>
                setChosenWorkspaceId(
                  event.target.value,
                )
              }
            >
              {availableWorkspaces.map(
                (workspace) => (
                  <option
                    key={workspace.id}
                    value={workspace.id}
                  >
                    {workspace.name}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-xs text-[#737986]">
          <span className="flex items-center gap-2">
            <FolderKanban size={14} />
            {availableWorkspaces.length}{' '}
            workspaces
          </span>

          <span className="flex items-center gap-2">
            <UsersRound size={14} />
            {ownedWorkspaces} owned
          </span>

          <span>
            Your role: {' '}
            {activeWorkspace?.role ??
              'Unknown'}
          </span>
        </div>
      </section>

      {/* QUERY ERROR */}

      {posts.isError && (
        <section
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 p-4"
        >
          <p className="text-sm text-red-700">
            {posts.error.message}
          </p>

          <button
            type="button"
            className="btn-secondary mt-3"
            onClick={() =>
              posts.refetch()
            }
          >
            <RefreshCcw size={15} />
            Retry loading content
          </button>
        </section>
      )}

      {/* STATISTIC CARDS */}

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              Publishing overview
            </h2>

            <p className="mt-1 text-sm text-[#737986]">
              Status totals from PostPilot&apos;s
              own content records.
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary"
            disabled={
              posts.isFetching
            }
            onClick={() =>
              posts.refetch()
            }
          >
            <RefreshCcw size={15} />
            {posts.isFetching
              ? 'Refreshing...'
              : 'Refresh'}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <div
                key={metric.label}
                className="panel"
              >
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${metric.background}`}
                >
                  <Icon
                    size={21}
                    className={metric.color}
                  />
                </div>

                <p className="mt-5 text-3xl font-semibold text-[#202532]">
                  {posts.isPending ||
                  posts.isError
                    ? '—'
                    : metric.value}
                </p>

                <p className="mt-2 text-sm text-[#737986]">
                  {metric.label}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* STATUS DISTRIBUTION */}

      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              Publishing status breakdown
            </h2>

            <p className="mt-1 text-sm text-[#737986]">
              Distribution of posts across
              their current publishing statuses.
            </p>
          </div>

          <Activity
            size={22}
            className="text-[#f47a4c]"
          />
        </div>

        {posts.isPending ||
        posts.isError ? (
          <p className="mt-6 text-sm text-[#737986]">
            {posts.isError
              ? 'Status information is unavailable.'
              : 'Loading publishing statistics...'}
          </p>
        ) : totalPosts === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#e7e8ed] p-8 text-center">
            <p className="font-medium">
              No content yet
            </p>

            <p className="mt-2 text-sm text-[#737986]">
              Create a draft in Content Studio
              to begin tracking publishing activity.
            </p>
          </div>
        ) : (
          <>
            <div
              className="mt-6 flex h-4 overflow-hidden rounded-full bg-slate-100"
              role="img"
              aria-label="Content distribution by publishing status"
            >
              {statusBreakdown
                .filter(
                  (item) =>
                    item.count > 0,
                )
                .map((item) => (
                  <div
                    key={item.status}
                    className={
                      STATUS_COLORS[
                        item.status
                      ]
                    }
                    style={{
                      width: `${item.percentage}%`,
                    }}
                    title={`${item.label}: ${item.count}`}
                  />
                ))}
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {statusBreakdown.map(
                (item) => (
                  <div
                    key={item.status}
                    className="rounded-xl border border-[#ececf0] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[item.status]}`}
                      />

                      <span className="text-xs text-[#737986]">
                        {item.label}
                      </span>
                    </div>

                    <p className="mt-3 text-xl font-semibold">
                      {item.count}
                    </p>

                    <p className="mt-1 text-xs text-[#8b929f]">
                      {item.percentage.toFixed(
                        1,
                      )}
                      %
                    </p>
                  </div>
                ),
              )}
            </div>
          </>
        )}
      </section>

      {/* UPCOMING AND RECENT ACTIVITY */}

      <div className="grid gap-6 xl:grid-cols-2">

        {/* UPCOMING SCHEDULED CONTENT */}

        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">
                Upcoming scheduled posts
              </h2>

              <p className="mt-1 text-sm text-[#737986]">
                Next five future publishing
                appointments.
              </p>
            </div>

            <Link
              href="/calendar"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#e96e44]"
            >
              Calendar
              <ArrowRight size={15} />
            </Link>
          </div>

          {posts.isPending ||
          posts.isError ? (
            <p className="mt-6 text-sm text-[#737986]">
              {posts.isError
                ? 'Upcoming posts are unavailable.'
                : 'Loading scheduled posts...'}
            </p>
          ) : upcomingPosts.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[#ececf0] p-6 text-center">
              <CalendarClock
                size={26}
                className="mx-auto text-[#f47a4c]"
              />

              <p className="mt-3 font-medium">
                Nothing scheduled ahead
              </p>

              <p className="mt-2 text-sm text-[#737986]">
                Schedule a draft to see it here.
              </p>

              <Link
                href="/content"
                className="btn-secondary mt-4"
              >
                Go to Content Studio
              </Link>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-[#ececf0]">
              {upcomingPosts.map(
                (post) => (
                  <article
                    key={post.id}
                    className="py-4 first:pt-0"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[#202532]">
                          {post.title}
                        </p>

                        <p className="mt-1 text-xs text-[#737986]">
                          {post.socialAccount
                            ?.displayName ??
                            'No account'}
                        </p>
                      </div>

                      <PublishingStatusBadge
                        status={post.status}
                      />
                    </div>

                    <p className="mt-2 flex items-center gap-2 text-xs text-[#737986]">
                      <Clock3 size={14} />
                      {formatDate(
                        post.scheduledAt,
                      )}
                    </p>
                  </article>
                ),
              )}
            </div>
          )}
        </section>

        {/* RECENT PUBLISHING ACTIVITY */}

        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">
                Recent publishing activity
              </h2>

              <p className="mt-1 text-sm text-[#737986]">
                Latest processing, simulated,
                and failed posts.
              </p>
            </div>

            <Link
              href="/content"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#e96e44]"
            >
              All content
              <ArrowRight size={15} />
            </Link>
          </div>

          {posts.isPending ||
          posts.isError ? (
            <p className="mt-6 text-sm text-[#737986]">
              {posts.isError
                ? 'Activity is unavailable.'
                : 'Loading recent activity...'}
            </p>
          ) : recentActivity.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[#ececf0] p-6 text-center">
              <Activity
                size={26}
                className="mx-auto text-[#f47a4c]"
              />

              <p className="mt-3 font-medium">
                No publishing activity yet
              </p>

              <p className="mt-2 text-sm text-[#737986]">
                Processing results will appear
                when scheduled posts become due.
              </p>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-[#ececf0]">
              {recentActivity.map(
                (post) => (
                  <article
                    key={post.id}
                    className="py-4 first:pt-0"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[#202532]">
                          {post.title}
                        </p>

                        <p className="mt-1 text-xs text-[#737986]">
                          {getActivityDate(
                            post,
                          ).toLocaleString()}
                        </p>
                      </div>

                      <PublishingStatusBadge
                        status={post.status}
                      />
                    </div>

                    <p className="mt-2 text-xs text-[#737986]">
                      Publishing attempts:{' '}
                      {post.attemptCount}
                    </p>

                    {post.lastPublishError && (
                      <p className="mt-2 break-words rounded-lg bg-red-50 p-2 text-xs text-red-700">
                        {post.lastPublishError}
                      </p>
                    )}
                  </article>
                ),
              )}
            </div>
          )}
        </section>
      </div>

      {/* WORKSPACE QUICK ACCESS */}

      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              Your workspaces
            </h2>

            <p className="mt-1 text-sm text-[#737986]">
              Manage your teams and permissions.
            </p>
          </div>

          <Link
            href="/workspaces"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#e96e44]"
          >
            Manage workspaces
            <ArrowRight size={15} />
          </Link>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {availableWorkspaces.map(
            (workspace) => (
              <Link
                key={workspace.id}
                href={`/workspaces?workspace=${workspace.id}`}
                className="rounded-xl border border-[#ececf0] p-4 transition hover:border-[#f47a4c]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff0e9] font-bold text-[#f47a4c]">
                    {workspace.name[0]
                      ?.toUpperCase()}
                  </div>

                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {workspace.name}
                    </p>

                    <p className="mt-1 text-xs capitalize text-[#737986]">
                      {workspace.role.toLowerCase()}
                    </p>
                  </div>
                </div>
              </Link>
            ),
          )}
        </div>
      </section>

      {/* DISCLAIMER */}

      <p className="text-xs leading-6 text-[#8b929f]">
        Dashboard statistics reflect PostPilot&apos;s
        internal content records. Simulated
        publishing is not a real YouTube upload,
        and these figures do not represent
        views, followers, or engagement metrics.
      </p>
    </div>
  );
}
