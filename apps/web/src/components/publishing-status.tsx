
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
} from 'lucide-react';

import type {
  ContentPost,
  ContentStatus,
} from '@/lib/types';

const MAX_ATTEMPTS = 3;

const statusLabels: Record<
  ContentStatus,
  string
> = {
  DRAFT: 'Draft',
  SCHEDULED: 'Scheduled',
  PROCESSING: 'Processing',
  SIMULATED: 'Simulated',
  FAILED: 'Failed',
};

const statusStyles: Record<
  ContentStatus,
  string
> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  SCHEDULED: 'bg-orange-50 text-orange-700',
  PROCESSING: 'bg-blue-50 text-blue-700',
  SIMULATED: 'bg-green-50 text-green-700',
  FAILED: 'bg-red-50 text-red-700',
};

function formatTimestamp(
  value: string | null,
): string {
  if (!value) return 'Not recorded';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? 'Invalid timestamp'
    : date.toLocaleString();
}

export function PublishingStatusBadge({
  status,
}: {
  status: ContentStatus;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[status]}`}
    >
      {status === 'PROCESSING' && (
        <LoaderCircle
          size={13}
          className="animate-spin"
          aria-hidden="true"
        />
      )}
      {statusLabels[status]}
    </span>
  );
}

export function PublishingStatusDetails({
  post,
}: {
  post: ContentPost;
}) {
  if (
    post.status === 'DRAFT' ||
    post.status === 'SCHEDULED'
  ) {
    return null;
  }

  const attempts = Math.max(
    0,
    post.attemptCount ?? 0,
  );

  const isProcessing =
    post.status === 'PROCESSING';

  const isSuccess =
    post.status === 'SIMULATED';

  const isFailure =
    post.status === 'FAILED';

  const retryPending =
    isProcessing &&
    Boolean(post.nextRetryAt);

  const containerStyle = isSuccess
    ? 'border-green-100 bg-green-50 text-green-800'
    : isFailure
      ? 'border-red-100 bg-red-50 text-red-700'
      : 'border-blue-100 bg-blue-50 text-blue-800';

  return (
    <section
      aria-label="Publishing details"
      aria-live="polite"
      className={`mt-4 rounded-xl border p-4 text-sm ${containerStyle}`}
    >
      <div className="flex items-center gap-2 font-semibold">
        {isSuccess && (
          <CheckCircle2
            size={18}
            aria-hidden="true"
          />
        )}

        {isFailure && (
          <AlertCircle
            size={18}
            aria-hidden="true"
          />
        )}

        {isProcessing && (
          <RefreshCw
            size={18}
            aria-hidden="true"
          />
        )}

        <span>
          {isSuccess
            ? 'Mock publishing completed'
            : isFailure
              ? 'Publishing failed'
              : retryPending
                ? 'Waiting for automatic retry'
                : 'Publishing in progress'}
        </span>
      </div>

      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs opacity-75">
            Processing attempts
          </dt>
          <dd className="mt-1 font-medium">
            {attempts} of {MAX_ATTEMPTS}
          </dd>
        </div>

        <div>
          <dt className="text-xs opacity-75">
            Last attempt
          </dt>
          <dd className="mt-1">
            {formatTimestamp(
              post.lastAttemptAt,
            )}
          </dd>
        </div>

        {isProcessing &&
          post.processingStartedAt && (
            <div>
              <dt className="text-xs opacity-75">
                Processing started
              </dt>
              <dd className="mt-1">
                {formatTimestamp(
                  post.processingStartedAt,
                )}
              </dd>
            </div>
          )}

        {retryPending && (
          <div>
            <dt className="text-xs opacity-75">
              Next retry (estimated)
            </dt>
            <dd className="mt-1 flex items-center gap-1">
              <Clock3
                size={14}
                aria-hidden="true"
              />
              {formatTimestamp(
                post.nextRetryAt,
              )}
            </dd>
          </div>
        )}

        {isSuccess && (
          <div>
            <dt className="text-xs opacity-75">
              Completed
            </dt>
            <dd className="mt-1">
              {formatTimestamp(
                post.processedAt,
              )}
            </dd>
          </div>
        )}
      </dl>

      {post.lastPublishError && (
        <div className="mt-3 rounded-lg border border-current/10 p-3">
          <p className="text-xs font-semibold">
            {isFailure
              ? 'Failure reason'
              : 'Last processing error'}
          </p>

          <p className="mt-1 break-words">
            {post.lastPublishError}
          </p>
        </div>
      )}

      {isProcessing && (
        <p className="mt-3 text-xs">
          PostPilot is managing this job
          automatically. The status will refresh
          while processing continues.
        </p>
      )}

      {isFailure && (
        <p className="mt-3 text-xs">
          An Owner or Editor can return this
          post to drafts, correct the issue,
          and schedule it again.
        </p>
      )}

      {isSuccess && (
        <p className="mt-3 text-xs">
          This was a local simulation.
          Nothing was uploaded to YouTube.
        </p>
      )}
    </section>
  );
}
