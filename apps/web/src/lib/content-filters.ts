
import type {
  ContentPost,
  ContentStatus,
} from './types';

export type ContentFilters = {
  search: string;
  status: ContentStatus | 'ALL';
  accountId: string;
  from: string;
  to: string;
  sort: 'NEWEST' | 'OLDEST';
};

export const DEFAULT_CONTENT_FILTERS: ContentFilters = {
  search: '',
  status: 'ALL',
  accountId: 'ALL',
  from: '',
  to: '',
  sort: 'NEWEST',
};

// Scheduled posts use their planned publishing date.
// Drafts without a schedule use their creation date.
export function contentDate(
  post: ContentPost,
): Date | null {
  const value =
    post.scheduledAt ?? post.createdAt;

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

// Interpret YYYY-MM-DD in the browser's local timezone.
export function localDateBoundary(
  value: string,
): Date | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(
    year,
    month - 1,
    day,
  );

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

export function filterContentPosts(
  posts: ContentPost[],
  filters: ContentFilters,
): ContentPost[] {
  const query = filters.search
    .trim()
    .toLocaleLowerCase();

  const fromDate =
    localDateBoundary(filters.from);

  const throughDate =
    localDateBoundary(filters.to);

  // Exclusive start of the next day makes
  // the end-date filter inclusive.
  const endExclusive = throughDate
    ? new Date(
        throughDate.getFullYear(),
        throughDate.getMonth(),
        throughDate.getDate() + 1,
      )
    : null;

  return posts
    .filter((post) => {
      // STATUS
      if (
        filters.status !== 'ALL' &&
        post.status !== filters.status
      ) {
        return false;
      }

      // UNASSIGNED SOCIAL ACCOUNT
      if (
        filters.accountId === 'UNASSIGNED' &&
        post.socialAccountId !== null
      ) {
        return false;
      }

      // SPECIFIC SOCIAL ACCOUNT
      if (
        filters.accountId !== 'ALL' &&
        filters.accountId !== 'UNASSIGNED' &&
        post.socialAccountId !== filters.accountId
      ) {
        return false;
      }

      // KEYWORD SEARCH
      if (
        query &&
        !`${post.title} ${post.body}`
          .toLocaleLowerCase()
          .includes(query)
      ) {
        return false;
      }

      // DATE FILTERS
      const date = contentDate(post);

      if (
        (fromDate || endExclusive) &&
        !date
      ) {
        return false;
      }

      if (
        date &&
        fromDate &&
        date < fromDate
      ) {
        return false;
      }

      if (
        date &&
        endExclusive &&
        date >= endExclusive
      ) {
        return false;
      }

      return true;
    })
    .sort((a, b) => {
      const aTime =
        contentDate(a)?.getTime() ?? 0;

      const bTime =
        contentDate(b)?.getTime() ?? 0;

      return filters.sort === 'OLDEST'
        ? aTime - bTime
        : bTime - aTime;
    });
}
