
'use client';

import {
  useMemo,
  useState,
} from 'react';

import Link from 'next/link';

import { useQuery } from '@tanstack/react-query';

import {
  ArrowRight,
  CalendarDays,
  FilePenLine,
  FilterX,
  RefreshCcw,
  Search,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';

import {
  PublishingStatusBadge,
} from '@/components/publishing-status';

import {
  DEFAULT_CONTENT_FILTERS,
  contentDate,
  filterContentPosts,
  type ContentFilters,
} from '@/lib/content-filters';

import type {
  ContentPost,
  ContentStatus,
  Workspace,
} from '@/lib/types';

// ---------------------------------------------
// STATUS OPTIONS
// ---------------------------------------------

const STATUSES: ContentStatus[] = [
  'DRAFT',
  'SCHEDULED',
  'PROCESSING',
  'SIMULATED',
  'FAILED',
];

// ---------------------------------------------
// DATE DISPLAY
// ---------------------------------------------

function displayDate(
  value: Date | null,
) {
  return value
    ? value.toLocaleString(
        undefined,
        {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        },
      )
    : 'No date available';
}

// ---------------------------------------------
// CONTENT EXPLORER
// ---------------------------------------------

export default function ExplorePage() {
  const [
    chosenWorkspaceId,
    setChosenWorkspaceId,
  ] = useState('');

  const [filters, setFilters] =
    useState<ContentFilters>(
      DEFAULT_CONTENT_FILTERS,
    );

  // -------------------------------------------
  // UPDATE FILTERS
  // -------------------------------------------

  function changeFilter<
    K extends keyof ContentFilters
  >(
    key: K,
    value: ContentFilters[K],
  ) {
    setFilters((current) => ({
      ...current,
      [key]: value,
    }));
  }

  // -------------------------------------------
  // WORKSPACES
  // -------------------------------------------

  const workspaces = useQuery({
    queryKey: ['workspaces'],

    queryFn: () =>
      apiRequest<Workspace[]>(
        '/api/backend/workspaces',
      ),

    retry: false,
  });

  const availableWorkspaces =
    workspaces.data ?? [];

  const workspaceId =
    availableWorkspaces.some(
      (workspace) =>
        workspace.id === chosenWorkspaceId,
    )
      ? chosenWorkspaceId
      : (availableWorkspaces[0]?.id ?? '');

  // -------------------------------------------
  // CONTENT
  // -------------------------------------------

  const posts = useQuery({
    queryKey: ['content', workspaceId],

    enabled: Boolean(workspaceId),

    queryFn: () =>
      apiRequest<ContentPost[]>(
        `/api/backend/content/workspaces/${workspaceId}/posts`,
      ),

    retry: false,

    refetchInterval: (query) => {
      const items = query.state.data;

      return items?.some(
        (item) =>
          item.status === 'SCHEDULED' ||
          item.status === 'PROCESSING',
      )
        ? 5_000
        : false;
    },
  });

  const allPosts = useMemo(
  () => posts.data ?? [],
  [posts.data],
);

  // -------------------------------------------
  // SOCIAL ACCOUNT OPTIONS
  // -------------------------------------------

  const accountOptions = useMemo(() => {
    const accounts =
      new Map<string, string>();

    for (const post of allPosts) {
      if (post.socialAccountId) {
        accounts.set(
          post.socialAccountId,
          post.socialAccount
            ?.displayName ??
            `Account ${post.socialAccountId.slice(0, 8)}`,
        );
      }
    }

    return [...accounts.entries()].sort(
      (a, b) =>
        a[1].localeCompare(b[1]),
    );
  }, [allPosts]);

  // -------------------------------------------
  // FILTERED CONTENT
  // -------------------------------------------

  const filteredPosts = useMemo(
    () =>
      filterContentPosts(
        allPosts,
        filters,
      ),
    [allPosts, filters],
  );

  const invalidRange = Boolean(
    filters.from &&
    filters.to &&
    filters.from > filters.to,
  );

  // -------------------------------------------
  // WORKSPACE LOADING / ERROR
  // -------------------------------------------

  if (workspaces.isPending) {
    return (
      <div className="panel">
        Loading your workspaces...
      </div>
    );
  }

  if (workspaces.isError) {
    return (
      <div
        className="panel"
        role="alert"
      >
        <p className="text-sm text-red-700">
          {workspaces.error.message}
        </p>

        <button
          type="button"
          className="btn-secondary mt-4"
          onClick={() =>
            void workspaces.refetch()
          }
        >
          Retry
        </button>
      </div>
    );
  }

  if (!workspaceId) {
    return (
      <section className="panel space-y-4">
        <h1 className="text-2xl font-semibold">
          Content Explorer
        </h1>

        <p className="text-sm text-[#737986]">
          Create a workspace before
          exploring content.
        </p>

        <Link
          href="/workspaces"
          className="btn-primary"
        >
          Manage workspaces
        </Link>
      </section>
    );
  }

  // -------------------------------------------
  // PAGE
  // -------------------------------------------

  return (
    <div className="space-y-6">

      {/* HEADER */}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[.15em] text-[#f47a4c]">
            CONTENT MANAGEMENT
          </p>

          <h1 className="mt-3 text-3xl font-semibold text-[#202532] sm:text-4xl">
            Content Explorer
          </h1>

          <p className="mt-2 text-sm text-[#737986]">
            Find posts by status, social
            account, keyword, or date.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/calendar"
            className="btn-secondary"
          >
            <CalendarDays size={16} />
            Calendar
          </Link>

          <Link
            href="/content"
            className="btn-primary"
          >
            <FilePenLine size={16} />
            Content Studio
          </Link>
        </div>
      </header>

      {/* FILTER PANEL */}

      <section
        className="panel space-y-5"
        aria-label="Content filters"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">
            Filter posts
          </h2>

          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              setFilters({
                ...DEFAULT_CONTENT_FILTERS,
              })
            }
          >
            <FilterX size={15} />
            Clear filters
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

          {/* WORKSPACE FILTER */}

          <label className="block text-xs font-semibold text-[#737986]">
            WORKSPACE

            <select
              className="field mt-2"
              value={workspaceId}
              onChange={(event) => {
                setChosenWorkspaceId(
                  event.target.value,
                );

                setFilters({
                  ...DEFAULT_CONTENT_FILTERS,
                });
              }}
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
          </label>

          {/* KEYWORD SEARCH */}

          <label className="block text-xs font-semibold text-[#737986]">
            SEARCH TITLE OR BODY

            <span className="relative mt-2 block">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8b929f]"
              />

              <input
                className="field pl-10"
                type="search"
                placeholder="Search content..."
                value={filters.search}
                onChange={(event) =>
                  changeFilter(
                    'search',
                    event.target.value,
                  )
                }
              />
            </span>
          </label>

          {/* STATUS */}

          <label className="block text-xs font-semibold text-[#737986]">
            PUBLISHING STATUS

            <select
              className="field mt-2"
              value={filters.status}
              onChange={(event) =>
                changeFilter(
                  'status',
                  event.target.value as
                    ContentFilters['status'],
                )
              }
            >
              <option value="ALL">
                All statuses
              </option>

              {STATUSES.map((status) => (
                <option
                  key={status}
                  value={status}
                >
                  {status.charAt(0) +
                    status.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </label>

          {/* SOCIAL ACCOUNT */}

          <label className="block text-xs font-semibold text-[#737986]">
            SOCIAL ACCOUNT

            <select
              className="field mt-2"
              value={filters.accountId}
              onChange={(event) =>
                changeFilter(
                  'accountId',
                  event.target.value,
                )
              }
            >
              <option value="ALL">
                All accounts
              </option>

              <option value="UNASSIGNED">
                Unassigned
              </option>

              {accountOptions.map(
                ([id, name]) => (
                  <option
                    key={id}
                    value={id}
                  >
                    {name}
                  </option>
                ),
              )}
            </select>
          </label>

          {/* START DATE */}

          <label className="block text-xs font-semibold text-[#737986]">
            FROM DATE

            <input
              className="field mt-2"
              type="date"
              value={filters.from}
              onChange={(event) =>
                changeFilter(
                  'from',
                  event.target.value,
                )
              }
            />
          </label>

          {/* END DATE */}

          <label className="block text-xs font-semibold text-[#737986]">
            THROUGH DATE

            <input
              className="field mt-2"
              type="date"
              value={filters.to}
              onChange={(event) =>
                changeFilter(
                  'to',
                  event.target.value,
                )
              }
            />
          </label>
        </div>

        {/* DATE INFORMATION AND SORT */}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-5 text-[#737986]">
            Dates use the scheduled time,
            or the creation time for
            unscheduled drafts. Times are
            shown in your browser timezone.
          </p>

          <label className="flex items-center gap-2 text-sm text-[#737986]">
            Sort

            <select
              className="field"
              value={filters.sort}
              onChange={(event) =>
                changeFilter(
                  'sort',
                  event.target.value as
                    ContentFilters['sort'],
                )
              }
            >
              <option value="NEWEST">
                Newest first
              </option>

              <option value="OLDEST">
                Oldest first
              </option>
            </select>
          </label>
        </div>

        {invalidRange && (
          <p
            role="alert"
            className="text-sm text-red-700"
          >
            The From date must be on
            or before the Through date.
          </p>
        )}
      </section>

      {/* RESULTS PANEL */}

      <section
        className="panel"
        aria-label="Filtered content results"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              Matching posts
            </h2>

            <p
              className="mt-1 text-sm text-[#737986]"
              role="status"
            >
              {posts.isPending ||
              posts.isError
                ? 'Results unavailable'
                : `${invalidRange ? 0 : filteredPosts.length} of ${allPosts.length} posts`}
            </p>
          </div>

          <button
            className="btn-secondary"
            type="button"
            disabled={posts.isFetching}
            onClick={() =>
              void posts.refetch()
            }
          >
            <RefreshCcw size={15} />

            {posts.isFetching
              ? 'Refreshing...'
              : 'Refresh'}
          </button>
        </div>

        {/* RESULT STATES */}

        {posts.isError ? (
          <div
            role="alert"
            className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            {posts.error.message}
          </div>
        ) : posts.isPending ? (
          <p className="text-sm text-[#737986]">
            Loading content...
          </p>
        ) : invalidRange ? (
          <p className="text-sm text-[#737986]">
            Correct the date range to
            view results.
          </p>
        ) : filteredPosts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#e7e8ed] p-8 text-center">
            <p className="font-semibold">
              No matching posts
            </p>

            <p className="mt-2 text-sm text-[#737986]">
              Try clearing some filters.
            </p>
          </div>
        ) : (

          // MATCHING POSTS

          <div className="divide-y divide-[#ececf0]">
            {filteredPosts.map((post) => (
              <article
                key={post.id}
                className="py-5 first:pt-0 last:pb-0"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words font-semibold text-[#202532]">
                      {post.title}
                    </h3>

                    <p className="mt-1 break-words text-sm text-[#737986]">
                      {post.socialAccount
                        ?.displayName ??
                        'Unassigned'}
                    </p>
                  </div>

                  <PublishingStatusBadge
                    status={post.status}
                  />
                </div>

                <p className="mt-3 line-clamp-3 whitespace-pre-wrap break-words text-sm text-[#4f5664]">
                  {post.body}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#737986]">
                  <span>
                    {post.scheduledAt
                      ? 'Scheduled: '
                      : 'Created: '}

                    {displayDate(
                      contentDate(post),
                    )}
                  </span>

                  <Link
                    href="/content"
                    className="inline-flex items-center gap-1 font-semibold text-[#e96e44]"
                  >
                    Open Content Studio
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <p className="text-xs text-[#8b929f]">
        Results show only posts in the
        selected workspace that your
        account is authorized to view.
        Filtering runs in the browser.
      </p>
    </div>
  );
}
