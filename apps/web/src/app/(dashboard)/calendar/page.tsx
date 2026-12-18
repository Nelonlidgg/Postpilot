
'use client';

import {
  useMemo,
  useRef,
  useState,
} from 'react';

import Link from 'next/link';

import { useQuery } from '@tanstack/react-query';

import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCcw,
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
// CALENDAR TYPES AND CONFIGURATION
// ---------------------------------------------

type CalendarEntry = ContentPost & {
  calendarDate: Date;
};

const WEEKDAYS = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

const STATUS_COLORS: Record<
  ContentStatus,
  string
> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  SCHEDULED: 'bg-orange-50 text-orange-700',
  PROCESSING: 'bg-blue-50 text-blue-700',
  SIMULATED: 'bg-green-50 text-green-700',
  FAILED: 'bg-red-50 text-red-700',
};

// ---------------------------------------------
// DATE HELPERS
// ---------------------------------------------

function dateKey(date: Date): string {
  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1,
  ).padStart(2, '0');

  const day = String(
    date.getDate(),
  ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function sameDay(
  first: Date,
  second: Date,
): boolean {
  return dateKey(first) === dateKey(second);
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDateTime(
  value: string | null,
): string {
  if (!value) {
    return 'Not available';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }

  return date.toLocaleString();
}

function formatMonth(date: Date): string {
  return date.toLocaleDateString(
    undefined,
    {
      month: 'long',
      year: 'numeric',
    },
  );
}

function formatSelectedDay(
  date: Date,
): string {
  return date.toLocaleDateString(
    undefined,
    {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    },
  );
}

function moveMonth(
  current: Date,
  offset: number,
): Date {
  return new Date(
    current.getFullYear(),
    current.getMonth() + offset,
    1,
  );
}

function buildCalendarDays(
  month: Date,
): Date[] {
  const firstDay = new Date(
    month.getFullYear(),
    month.getMonth(),
    1,
  );

  const firstVisibleDay = new Date(
    firstDay.getFullYear(),
    firstDay.getMonth(),
    1 - firstDay.getDay(),
  );

  // Six rows ensure a consistent calendar layout.
  return Array.from(
    { length: 42 },
    (_, index) =>
      new Date(
        firstVisibleDay.getFullYear(),
        firstVisibleDay.getMonth(),
        firstVisibleDay.getDate() + index,
      ),
  );
}

function getCalendarDate(
  post: ContentPost,
): Date | null {
  if (!post.scheduledAt) {
    return null;
  }

  const date = new Date(
    post.scheduledAt,
  );

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

// ---------------------------------------------
// CALENDAR PAGE
// ---------------------------------------------

export default function CalendarPage() {
  // Used to scroll directly to post details
  // when the user selects a calendar date.
  const detailsRef =
    useRef<HTMLElement>(null);

  const [
    chosenWorkspaceId,
    setChosenWorkspaceId,
  ] = useState('');

  const [initialToday] = useState(
    () => new Date(),
  );

  const [visibleMonth, setVisibleMonth] =
    useState(
      () =>
        new Date(
          initialToday.getFullYear(),
          initialToday.getMonth(),
          1,
        ),
    );

  const [selectedDate, setSelectedDate] =
    useState(
      () =>
        new Date(
          initialToday.getFullYear(),
          initialToday.getMonth(),
          initialToday.getDate(),
        ),
    );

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
  // LOAD CONTENT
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

    // Refresh scheduled and processing posts.
    refetchInterval: (query) => {
      const items = query.state.data;

      const hasActivePublishing =
        items?.some(
          (post) =>
            post.status === 'SCHEDULED' ||
            post.status === 'PROCESSING',
        );

      return hasActivePublishing
        ? 5_000
        : false;
    },
  });

  // -------------------------------------------
  // PREPARE CALENDAR DATA
  // -------------------------------------------

  const calendarDays = useMemo(
    () => buildCalendarDays(visibleMonth),
    [visibleMonth],
  );

  const calendarEntries = useMemo(
    (): CalendarEntry[] => {
      const entries: CalendarEntry[] = [];

      for (const post of posts.data ?? []) {
        const calendarDate =
          getCalendarDate(post);

        if (calendarDate) {
          entries.push({
            ...post,
            calendarDate,
          });
        }
      }

      return entries.sort(
        (a, b) =>
          a.calendarDate.getTime() -
          b.calendarDate.getTime(),
      );
    },
    [posts.data],
  );

  // Group content by local calendar date.
  const postsByDay = useMemo(() => {
    const result = new Map<
      string,
      CalendarEntry[]
    >();

    for (const entry of calendarEntries) {
      const key = dateKey(
        entry.calendarDate,
      );

      const existing =
        result.get(key) ?? [];

      existing.push(entry);

      result.set(
        key,
        existing,
      );
    }

    return result;
  }, [calendarEntries]);

  // Posts scheduled for the selected day.
  const selectedPosts =
    postsByDay.get(
      dateKey(selectedDate),
    ) ?? [];

  // Posts from the currently visible month.
  const visibleMonthEntries =
    calendarEntries.filter(
      (entry) =>
        entry.calendarDate.getFullYear() ===
          visibleMonth.getFullYear() &&
        entry.calendarDate.getMonth() ===
          visibleMonth.getMonth(),
    );

  // -------------------------------------------
  // MONTHLY STATISTICS
  // -------------------------------------------

  const scheduledCount =
    visibleMonthEntries.filter(
      (post) =>
        post.status === 'SCHEDULED',
    ).length;

  const processingCount =
    visibleMonthEntries.filter(
      (post) =>
        post.status === 'PROCESSING',
    ).length;

  const completedCount =
    visibleMonthEntries.filter(
      (post) =>
        post.status === 'SIMULATED',
    ).length;

  const failedCount =
    visibleMonthEntries.filter(
      (post) =>
        post.status === 'FAILED',
    ).length;

  // -------------------------------------------
  // CALENDAR NAVIGATION
  // -------------------------------------------

  function changeMonth(offset: number) {
    const nextMonth = moveMonth(
      visibleMonth,
      offset,
    );

    setVisibleMonth(nextMonth);

    setSelectedDate(nextMonth);
  }

  function goToToday() {
    const today = new Date();

    setVisibleMonth(
      new Date(
        today.getFullYear(),
        today.getMonth(),
        1,
      ),
    );

    setSelectedDate(
      new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
      ),
    );
  }

  // -------------------------------------------
  // SELECT DATE AND SCROLL TO DETAILS
  // -------------------------------------------

  function selectCalendarDate(day: Date) {
    // Update the selected date.
    setSelectedDate(day);

    // If a date belongs to a neighboring month,
    // navigate to that month too.
    const isCurrentMonth =
      day.getMonth() ===
        visibleMonth.getMonth() &&
      day.getFullYear() ===
        visibleMonth.getFullYear();

    if (!isCurrentMonth) {
      setVisibleMonth(
        new Date(
          day.getFullYear(),
          day.getMonth(),
          1,
        ),
      );
    }

    // Scroll to the selected-date details panel.
    detailsRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  // -------------------------------------------
  // LOADING AND ERROR STATES
  // -------------------------------------------

  if (workspaces.isPending) {
    return (
      <div className="panel">
        Loading your calendar...
      </div>
    );
  }

  if (workspaces.isError) {
    return (
      <div className="panel">
        <p className="text-sm text-red-600">
          {workspaces.error.message}
        </p>

        <button
          type="button"
          className="btn-secondary mt-4"
          onClick={() =>
            workspaces.refetch()
          }
        >
          <RefreshCcw size={16} />
          Retry
        </button>
      </div>
    );
  }

  if (!workspaceId) {
    return (
      <div className="panel space-y-4">
        <h1 className="text-xl font-semibold">
          Publishing Calendar
        </h1>

        <p className="text-sm text-[#737986]">
          Create a workspace to start
          scheduling content.
        </p>

        <Link
          href="/workspaces"
          className="btn-primary"
        >
          Manage workspaces
        </Link>
      </div>
    );
  }

  // -------------------------------------------
  // RENDER PAGE
  // -------------------------------------------

  return (
    <div className="space-y-7">

      {/* PAGE HEADER */}

      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-[#f47a4c]">
            CONTENT SCHEDULING
          </p>

          <h1 className="mt-3 text-3xl font-semibold text-[#202532] sm:text-4xl">
            Publishing Calendar
          </h1>

          <p className="mt-3 text-sm text-[#737986]">
            Explore your scheduled content
            and publishing activity.
          </p>
        </div>

        {/* WORKSPACE SELECTOR */}

        <div>
          <label
            htmlFor="calendarWorkspace"
            className="mb-2 block text-xs font-semibold text-[#737986]"
          >
            ACTIVE WORKSPACE
          </label>

          <select
            id="calendarWorkspace"
            className="field min-w-[220px]"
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
      </header>

      {/* MONTHLY STATISTICS */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Scheduled',
            value: scheduledCount,
            color: 'text-orange-600',
          },
          {
            label: 'Processing',
            value: processingCount,
            color: 'text-blue-600',
          },
          {
            label: 'Simulated',
            value: completedCount,
            color: 'text-green-600',
          },
          {
            label: 'Failed',
            value: failedCount,
            color: 'text-red-600',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="panel"
          >
            <p
              className={`text-3xl font-semibold ${stat.color}`}
            >
              {posts.isPending
                ? '—'
                : stat.value}
            </p>

            <p className="mt-2 text-sm text-[#737986]">
              {stat.label} this month
            </p>
          </div>
        ))}
      </div>

      {/* MAIN CALENDAR */}

      <section className="panel">

        {/* MONTH NAVIGATION */}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarDays
              size={23}
              className="text-[#f47a4c]"
            />

            <div>
              <h2 className="text-xl font-semibold">
                {formatMonth(visibleMonth)}
              </h2>

              <p className="mt-1 text-xs text-[#737986]">
                Click any date to view its posts.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={goToToday}
            >
              Today
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                changeMonth(-1)
              }
              aria-label="Previous month"
            >
              <ChevronLeft size={17} />
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                changeMonth(1)
              }
              aria-label="Next month"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>

        {/* LOADING ERROR */}

        {posts.isError && (
          <div
            role="alert"
            className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            <p>
              {posts.error.message}
            </p>

            <button
              type="button"
              className="btn-secondary mt-3"
              onClick={() =>
                posts.refetch()
              }
            >
              Retry
            </button>
          </div>
        )}

        {posts.isPending && (
          <p
            role="status"
            className="mb-5 text-sm text-[#737986]"
          >
            Loading scheduled content...
          </p>
        )}

        {/* STATUS LEGEND */}

        <div className="mb-5 flex flex-wrap gap-4 text-xs text-[#737986]">
          {[
            ['bg-orange-400', 'Scheduled'],
            ['bg-blue-500', 'Processing'],
            ['bg-green-500', 'Simulated'],
            ['bg-red-500', 'Failed'],
          ].map(([color, label]) => (
            <div
              key={label}
              className="flex items-center gap-2"
            >
              <span
                className={`h-2 w-2 rounded-full ${color}`}
              />
              {label}
            </div>
          ))}
        </div>

        {/* RESPONSIVE CALENDAR */}

        <div className="overflow-x-auto">
          <div className="min-w-[700px]">

            {/* WEEKDAY HEADERS */}

            <div className="grid grid-cols-7 gap-2">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="pb-3 text-center text-xs font-semibold uppercase tracking-wide text-[#8b929f]"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* CALENDAR CELLS */}

            <div className="grid grid-cols-7 gap-2">
              {calendarDays.map((day) => {
                const key = dateKey(day);

                const dayPosts =
                  postsByDay.get(key) ?? [];

                const isCurrentMonth =
                  day.getMonth() ===
                    visibleMonth.getMonth() &&
                  day.getFullYear() ===
                    visibleMonth.getFullYear();

                const isToday = sameDay(
                  day,
                  new Date(),
                );

                const isSelected = sameDay(
                  day,
                  selectedDate,
                );

                return (
                  <button
                    key={key}
                    type="button"
                    aria-label={`${formatSelectedDay(day)}, ${dayPosts.length} posts`}
                    aria-pressed={isSelected}

                    // Selecting a date now also
                    // scrolls to its post details.
                    onClick={() =>
                      selectCalendarDate(day)
                    }

                    className={`min-h-[118px] rounded-xl border p-2 text-left transition hover:border-[#f47a4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f47a4c] ${
                      isSelected
                        ? 'border-[#f47a4c] bg-[#fff5ef]'
                        : 'border-[#e9e9ed] bg-white'
                    } ${
                      !isCurrentMonth
                        ? 'opacity-45'
                        : ''
                    }`}
                  >
                    {/* DAY NUMBER */}

                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                        isToday
                          ? 'bg-[#f47a4c] text-white'
                          : 'text-[#354052]'
                      }`}
                    >
                      {day.getDate()}
                    </span>

                    {/* POSTS FOR DAY */}

                    <div className="mt-2 space-y-1">
                      {dayPosts
                        .slice(0, 2)
                        .map((post) => (
                          <div
                            key={post.id}
                            title={post.title}
                            className={`truncate rounded px-2 py-1 text-[10px] font-medium ${STATUS_COLORS[post.status]}`}
                          >
                            {formatTime(
                              post.calendarDate,
                            )}{' '}
                            {post.title}
                          </div>
                        ))}

                      {dayPosts.length > 2 && (
                        <p className="px-1 text-[10px] font-semibold text-[#737986]">
                          +{dayPosts.length - 2} more
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------
          SELECTED DATE DETAILS
          ------------------------------------- */}

      <section
        ref={detailsRef}
        className="panel scroll-mt-6"
      >

        {/* SELECTED DATE HEADER */}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              {formatSelectedDay(
                selectedDate,
              )}
            </h2>

            <p className="mt-1 text-sm text-[#737986]">
              {selectedPosts.length === 1
                ? '1 content item'
                : `${selectedPosts.length} content items`}
            </p>
          </div>

          <Link
            href="/content"
            className="btn-secondary"
          >
            Content Studio
            <ArrowUpRight size={15} />
          </Link>
        </div>

        {/* EMPTY SELECTED DATE */}

        {selectedPosts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#e7e8ed] px-6 py-10 text-center">
            <CalendarDays
              size={28}
              className="mx-auto text-[#a0a5af]"
            />

            <p className="mt-3 text-sm font-medium">
              No content scheduled for this date
            </p>

            <p className="mt-2 text-xs text-[#737986]">
              You can create and schedule
              posts from Content Studio.
            </p>
          </div>
        ) : (

          // POSTS FOR SELECTED DATE

          <div className="space-y-3">
            {selectedPosts.map((post) => (
              <article
                key={post.id}
                className="rounded-xl border border-[#e7e8ed] p-4"
              >

                {/* POST TITLE AND STATUS */}

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[#202532]">
                      {post.title}
                    </h3>

                    <p className="mt-1 text-xs text-[#737986]">
                      {post.socialAccount
                        ?.displayName ??
                        'No social account selected'}
                    </p>
                  </div>

                  <PublishingStatusBadge
                    status={post.status}
                  />
                </div>

                {/* POST BODY */}

                <p className="mt-3 whitespace-pre-wrap break-words text-sm text-[#4f5664]">
                  {post.body}
                </p>

                {/* PUBLISHING METADATA */}

                <div className="mt-4 flex flex-wrap gap-4 text-xs text-[#737986]">
                  <span className="flex items-center gap-1">
                    <Clock3 size={14} />

                    {formatDateTime(
                      post.scheduledAt,
                    )}
                  </span>

                  <span>
                    Attempts: {post.attemptCount}
                  </span>

                  {post.processedAt && (
                    <span>
                      Processed:{' '}
                      {formatDateTime(
                        post.processedAt,
                      )}
                    </span>
                  )}

                  {post.nextRetryAt && (
                    <span>
                      Next retry:{' '}
                      {formatDateTime(
                        post.nextRetryAt,
                      )}
                    </span>
                  )}
                </div>

                {/* PUBLISHING ERROR */}

                {post.lastPublishError && (
                  <p
                    className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700"
                  >
                    {post.lastPublishError}
                  </p>
                )}

                {/* SIMULATION NOTICE */}

                <p className="mt-3 text-xs text-[#8b929f]">
                  Publishing is simulated.
                  No external upload occurs.
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
