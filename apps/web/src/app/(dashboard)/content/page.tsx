
'use client';

import {
  useState,
  type FormEvent,
} from 'react';

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  CalendarClock,
  CheckCircle2,
  FilePenLine,
  Pencil,
  Plus,
  RefreshCcw,
  Trash2,
  X,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';

import type {
  ContentPost,
  SocialAccount,
  Workspace,
} from '@/lib/types';

type ContentInput = {
  title: string;
  body: string;
  socialAccountId?: string;
};

function formatDate(value: string | null) {
  if (!value) {
    return 'Not available';
  }

  return new Date(value).toLocaleString();
}

function StatusBadge({
  status,
}: {
  status: ContentPost['status'];
}) {
  const styles = {
    DRAFT: 'bg-slate-100 text-slate-700',
    SCHEDULED: 'bg-orange-50 text-orange-700',
    SIMULATED: 'bg-green-50 text-green-700',
    FAILED: 'bg-red-50 text-red-700',
  };

  const labels = {
    DRAFT: 'Draft',
    SCHEDULED: 'Scheduled',
    SIMULATED: 'Simulated',
    FAILED: 'Failed',
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export default function ContentPage() {
  const queryClient = useQueryClient();

  const [
    chosenWorkspaceId,
    setChosenWorkspaceId,
  ] = useState('');

  const [editingId, setEditingId] =
    useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [accountId, setAccountId] =
    useState('');

  const [scheduleTimes, setScheduleTimes] =
    useState<Record<string, string>>({});

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // -------------------------------------------
  // Load workspaces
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

  const workspace = availableWorkspaces.find(
    (item) => item.id === workspaceId,
  );

  const canEdit =
    workspace?.role === 'OWNER' ||
    workspace?.role === 'EDITOR';

  // -------------------------------------------
  // Fetch posts and refresh scheduled content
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
        (post) => post.status === 'SCHEDULED',
      )
        ? 10_000
        : false;
    },
  });

  // -------------------------------------------
  // Load connected social accounts
  // -------------------------------------------

  const accounts = useQuery({
    queryKey: ['social-accounts', workspaceId],

    enabled: Boolean(workspaceId),

    queryFn: () =>
      apiRequest<SocialAccount[]>(
        `/api/backend/social-accounts/workspaces/${workspaceId}`,
      ),

    retry: false,
  });

  const availableAccounts =
    (accounts.data ?? []).filter(
      (account) =>
        account.status === 'CONNECTED',
    );

  // -------------------------------------------
  // Helpers
  // -------------------------------------------

  async function reloadPosts() {
    await queryClient.invalidateQueries({
      queryKey: ['content', workspaceId],
    });
  }

  function clearForm() {
    setEditingId(null);
    setTitle('');
    setBody('');
    setAccountId('');
  }

  function clearNotifications() {
    setError('');
    setMessage('');
  }

  // -------------------------------------------
  // Create or update drafts
  // -------------------------------------------

  const savePost = useMutation({
    mutationFn: (input: ContentInput) => {
      const path = editingId
        ? `/api/backend/content/workspaces/${workspaceId}/posts/${editingId}`
        : `/api/backend/content/workspaces/${workspaceId}/posts`;

      return apiRequest<ContentPost>(path, {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(input),
      });
    },

    onSuccess: async () => {
      setMessage(
        editingId
          ? 'Draft updated successfully.'
          : 'Draft saved successfully.',
      );

      setError('');
      clearForm();

      await reloadPosts();
    },

    onError: (err: Error) => {
      setError(err.message);
      setMessage('');
    },
  });

  // -------------------------------------------
  // Schedule a draft
  // -------------------------------------------

  const schedulePost = useMutation({
    mutationFn: ({
      postId,
      scheduledAt,
    }: {
      postId: string;
      scheduledAt: string;
    }) =>
      apiRequest(
        `/api/backend/content/workspaces/${workspaceId}/posts/${postId}/schedule`,
        {
          method: 'POST',
          body: JSON.stringify({
            scheduledAt,
          }),
        },
      ),

    onSuccess: async () => {
      setMessage(
        'Content scheduled successfully. PostPilot will simulate processing when it becomes due.',
      );

      setError('');
      await reloadPosts();
    },

    onError: (err: Error) => {
      setError(err.message);
      setMessage('');
    },
  });

  // -------------------------------------------
  // Unschedule or return failed content to draft
  // -------------------------------------------

  const unschedulePost = useMutation({
    mutationFn: (postId: string) =>
      apiRequest(
        `/api/backend/content/workspaces/${workspaceId}/posts/${postId}/unschedule`,
        {
          method: 'POST',
        },
      ),

    onSuccess: async () => {
      setMessage(
        'Content returned to drafts.',
      );

      setError('');
      await reloadPosts();
    },

    onError: (err: Error) => {
      setError(err.message);
      setMessage('');
    },
  });

  // -------------------------------------------
  // Delete drafts
  // -------------------------------------------

  const deletePost = useMutation({
    mutationFn: (postId: string) =>
      apiRequest(
        `/api/backend/content/workspaces/${workspaceId}/posts/${postId}`,
        {
          method: 'DELETE',
        },
      ),

    onSuccess: async () => {
      setMessage('Draft deleted.');
      setError('');

      await reloadPosts();
    },

    onError: (err: Error) => {
      setError(err.message);
      setMessage('');
    },
  });

  // -------------------------------------------
  // Form actions
  // -------------------------------------------

  function handleSave(event: FormEvent) {
    event.preventDefault();

    if (!canEdit) return;

    clearNotifications();

    savePost.mutate({
      title: title.trim(),
      body: body.trim(),
      ...(accountId
        ? { socialAccountId: accountId }
        : {}),
    });
  }

  function startEditing(post: ContentPost) {
    if (post.status !== 'DRAFT') return;

    setEditingId(post.id);
    setTitle(post.title);
    setBody(post.body);
    setAccountId(
      post.socialAccountId ?? '',
    );

    clearNotifications();

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  function handleSchedule(post: ContentPost) {
    const localValue = scheduleTimes[post.id];

    if (!localValue) {
      setError(
        'Select a scheduling date and time.',
      );
      return;
    }

    const date = new Date(localValue);

    if (Number.isNaN(date.getTime())) {
      setError(
        'Invalid scheduling date.',
      );
      return;
    }

    if (date.getTime() <= Date.now() + 60_000) {
      setError(
        'Choose a time at least one minute in the future.',
      );
      return;
    }

    clearNotifications();

    schedulePost.mutate({
      postId: post.id,
      scheduledAt: date.toISOString(),
    });
  }

  function handleDelete(post: ContentPost) {
    if (post.status !== 'DRAFT') return;

    const confirmed = window.confirm(
      `Delete draft "${post.title}"?`,
    );

    if (!confirmed) return;

    clearNotifications();
    deletePost.mutate(post.id);
  }

  // -------------------------------------------
  // Initial loading and error states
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
      <div className="panel">
        <p className="text-sm text-red-600">
          {workspaces.error.message}
        </p>

        <button
          type="button"
          className="btn-secondary mt-4"
          onClick={() => workspaces.refetch()}
        >
          <RefreshCcw size={16} />
          Retry
        </button>
      </div>
    );
  }

  if (!workspaceId) {
    return (
      <div className="panel">
        Create a workspace before writing content.
      </div>
    );
  }

  // -------------------------------------------
  // Derived statistics
  // -------------------------------------------

  const allPosts = posts.data ?? [];

  const drafts = allPosts.filter(
    (post) => post.status === 'DRAFT',
  );

  const scheduled = allPosts.filter(
    (post) => post.status === 'SCHEDULED',
  );

  const simulated = allPosts.filter(
    (post) => post.status === 'SIMULATED',
  );

  const failed = allPosts.filter(
    (post) => post.status === 'FAILED',
  );

  const stats = [
    {
      label: 'Total content',
      value: allPosts.length,
    },
    {
      label: 'Drafts',
      value: drafts.length,
    },
    {
      label: 'Scheduled',
      value: scheduled.length,
    },
    {
      label: 'Simulated',
      value: simulated.length,
    },
    {
      label: 'Failed',
      value: failed.length,
    },
  ];

  return (
    <div className="space-y-7">
      {/* Header */}

      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-[#f47a4c]">
            CONTENT MANAGEMENT
          </p>

          <h1 className="mt-3 text-3xl font-semibold text-[#202532] sm:text-4xl">
            Content Studio
          </h1>

          <p className="mt-3 text-sm text-[#737986]">
            Create drafts, schedule content, and
            monitor background processing.
          </p>
        </div>

        <div>
          <label
            htmlFor="contentWorkspace"
            className="mb-2 block text-xs font-semibold text-[#737986]"
          >
            ACTIVE WORKSPACE
          </label>

          <select
            id="contentWorkspace"
            className="field min-w-[220px]"
            value={workspaceId}
            onChange={(event) => {
              setChosenWorkspaceId(
                event.target.value,
              );

              clearForm();
              clearNotifications();
            }}
          >
            {availableWorkspaces.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Notifications */}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {message && (
        <p
          role="status"
          className="rounded-xl bg-green-50 p-4 text-sm text-green-800"
        >
          {message}
        </p>
      )}

      {/* Statistics */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((item) => (
          <div
            key={item.label}
            className="panel"
          >
            <p className="text-3xl font-semibold text-[#202532]">
              {posts.isPending
                ? '—'
                : item.value}
            </p>

            <p className="mt-2 text-sm text-[#737986]">
              {item.label}
            </p>
          </div>
        ))}
      </div>

      {/* Draft editor */}

      {canEdit && (
        <section className="panel">
          <div className="mb-6 flex items-center gap-3">
            <FilePenLine
              size={23}
              className="text-[#f47a4c]"
            />

            <div>
              <h2 className="text-xl font-semibold">
                {editingId
                  ? 'Edit draft'
                  : 'Create a draft'}
              </h2>

              <p className="mt-1 text-sm text-[#737986]">
                Write content and save it before
                scheduling.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSave}
            className="space-y-5"
          >
            <div>
              <label
                htmlFor="postTitle"
                className="mb-2 block text-sm font-medium"
              >
                Content title
              </label>

              <input
                id="postTitle"
                className="field w-full"
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                minLength={2}
                maxLength={120}
                placeholder="e.g. Friday product launch"
                required
              />
            </div>

            <div>
              <label
                htmlFor="postBody"
                className="mb-2 block text-sm font-medium"
              >
                Content
              </label>

              <textarea
                id="postBody"
                value={body}
                onChange={(event) =>
                  setBody(event.target.value)
                }
                rows={7}
                maxLength={5000}
                placeholder="Write your content here..."
                className="field w-full"
                required
              />

              <p className="mt-1 text-right text-xs text-[#8b929f]">
                {body.length}/5000
              </p>
            </div>

            <div>
              <label
                htmlFor="contentChannel"
                className="mb-2 block text-sm font-medium"
              >
                Social account
              </label>

              <select
                id="contentChannel"
                className="field w-full"
                value={accountId}
                onChange={(event) =>
                  setAccountId(event.target.value)
                }
              >
                <option value="">
                  Choose later
                </option>

                {availableAccounts.map((account) => (
                  <option
                    key={account.id}
                    value={account.id}
                  >
                    {account.displayName} (
                    {account.provider})
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-[#8b929f]">
                A connected social account is
                required before scheduling.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                className="btn-primary"
                disabled={savePost.isPending}
              >
                <Plus size={16} />

                {savePost.isPending
                  ? 'Saving...'
                  : editingId
                    ? 'Save changes'
                    : 'Save draft'}
              </button>

              {editingId && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={clearForm}
                >
                  <X size={16} />
                  Cancel editing
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Content list */}

      <section className="panel">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CalendarClock
              size={22}
              className="text-[#f47a4c]"
            />

            <div>
              <h2 className="text-xl font-semibold">
                Your content
              </h2>

              <p className="mt-1 text-sm text-[#737986]">
                Review drafts and monitor
                scheduled content.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => posts.refetch()}
            disabled={posts.isFetching}
          >
            <RefreshCcw size={15} />
            {posts.isFetching
              ? 'Refreshing...'
              : 'Refresh list'}
          </button>
        </div>

        {posts.isPending && (
          <p className="py-10 text-sm text-[#737986]">
            Loading content...
          </p>
        )}

        {posts.isError && (
          <p
            role="alert"
            className="py-5 text-sm text-red-600"
          >
            {posts.error.message}
          </p>
        )}

        {posts.isSuccess &&
          allPosts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#e8e9ed] p-10 text-center">
              <FilePenLine
                size={30}
                className="mx-auto text-[#f47a4c]"
              />

              <h3 className="mt-4 font-semibold">
                No content yet
              </h3>

              <p className="mt-2 text-sm text-[#737986]">
                Your first draft will appear here.
              </p>
            </div>
          )}

        <div className="space-y-4">
          {allPosts.map((post) => (
            <article
              key={post.id}
              className="rounded-2xl border border-[#e8e9ed] p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">
                    {post.title}
                  </h3>

                  <p className="mt-2 text-xs text-[#737986]">
                    {post.socialAccount
                      ?.displayName ??
                      'No channel selected'}
                  </p>
                </div>

                <StatusBadge
                  status={post.status}
                />
              </div>

              <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-[#4f5664]">
                {post.body}
              </p>

              <p className="mt-4 text-xs text-[#737986]">
                {post.scheduledAt
                  ? `Scheduled for: ${formatDate(
                      post.scheduledAt,
                    )}`
                  : 'Not scheduled'}
              </p>

              {/* Mock publishing success */}

              {post.status === 'SIMULATED' && (
                <div className="mt-3 rounded-xl border border-green-100 bg-green-50 p-3 text-sm text-green-800">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={17} />

                    <p className="font-semibold">
                      Mock publishing completed
                    </p>
                  </div>

                  <p className="mt-2">
                    Processed:{' '}
                    {formatDate(post.processedAt)}
                  </p>

                  <p className="mt-1 text-xs">
                    This content was not uploaded
                    to YouTube.
                  </p>
                </div>
              )}

              {/* Processing failure */}

              {post.status === 'FAILED' && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700"
                >
                  <p className="font-semibold">
                    Processing failed
                  </p>

                  <p className="mt-2">
                    {post.lastPublishError ??
                      'An unknown processing error occurred.'}
                  </p>
                </div>
              )}

              {/* Actions */}

              {canEdit && (
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#ececf0] pt-4">
                  {post.status === 'DRAFT' && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          startEditing(post)
                        }
                      >
                        <Pencil size={15} />
                        Edit
                      </button>

                      <input
                        type="datetime-local"
                        aria-label={`Schedule ${post.title}`}
                        className="field"
                        value={
                          scheduleTimes[post.id] ??
                          ''
                        }
                        onChange={(event) =>
                          setScheduleTimes(
                            (current) => ({
                              ...current,
                              [post.id]:
                                event.target.value,
                            }),
                          )
                        }
                      />

                      <button
                        type="button"
                        className="btn-primary"
                        disabled={
                          schedulePost.isPending
                        }
                        onClick={() =>
                          handleSchedule(post)
                        }
                      >
                        <CalendarClock size={15} />
                        Schedule
                      </button>

                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={
                          deletePost.isPending
                        }
                        onClick={() =>
                          handleDelete(post)
                        }
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </>
                  )}

                  {(post.status === 'SCHEDULED' ||
                    post.status === 'FAILED') && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={
                        unschedulePost.isPending
                      }
                      onClick={() => {
                        clearNotifications();
                        unschedulePost.mutate(
                          post.id,
                        );
                      }}
                    >
                      <X size={15} />

                      {post.status === 'FAILED'
                        ? 'Return to draft'
                        : 'Unschedule'}
                    </button>
                  )}

                  {/* Simulated posts are read-only */}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Publishing disclaimer */}

      <p className="text-xs leading-6 text-[#8b929f]">
        PostPilot processes scheduled content
        using a Redis-backed background worker.
        Processing is simulated and no content
        is uploaded to YouTube yet.
      </p>
    </div>
  );
}
