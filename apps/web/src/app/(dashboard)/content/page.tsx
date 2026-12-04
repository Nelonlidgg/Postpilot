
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
  FilePenLine,
  Pencil,
  Plus,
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
  if (!value) return 'Not scheduled';

  return new Date(value).toLocaleString();
}

export default function ContentPage() {
  const queryClient = useQueryClient();

  const [chosenWorkspaceId, setChosenWorkspaceId] =
    useState('');

  const [editingId, setEditingId] =
    useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [accountId, setAccountId] = useState('');

  const [scheduleTimes, setScheduleTimes] =
    useState<Record<string, string>>({});

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const workspaces = useQuery({
    queryKey: ['workspaces'],
    queryFn: () =>
      apiRequest<Workspace[]>(
        '/api/backend/workspaces',
      ),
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

  const workspace =
    availableWorkspaces.find(
      (item) => item.id === workspaceId,
    );

  const canEdit =
    workspace?.role === 'OWNER' ||
    workspace?.role === 'EDITOR';

  const posts = useQuery({
    queryKey: ['content', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: () =>
      apiRequest<ContentPost[]>(
        `/api/backend/content/workspaces/${workspaceId}/posts`,
      ),
  });

  const accounts = useQuery({
    queryKey: ['social-accounts', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: () =>
      apiRequest<SocialAccount[]>(
        `/api/backend/social-accounts/workspaces/${workspaceId}`,
      ),
  });

  const availableAccounts =
    (accounts.data ?? []).filter(
      (account) =>
        account.status === 'CONNECTED',
    );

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
      setError('');
      setMessage(
        editingId
          ? 'Draft updated successfully.'
          : 'Draft saved successfully.',
      );

      clearForm();
      await reloadPosts();
    },

    onError: (err: Error) => {
      setError(err.message);
    },
  });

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
      setMessage('Content scheduled in PostPilot.');
      setError('');
      await reloadPosts();
    },

    onError: (err: Error) => {
      setError(err.message);
    },
  });

  const unschedulePost = useMutation({
    mutationFn: (postId: string) =>
      apiRequest(
        `/api/backend/content/workspaces/${workspaceId}/posts/${postId}/unschedule`,
        {
          method: 'POST',
        },
      ),

    onSuccess: async () => {
      setMessage('Content moved back to drafts.');
      setError('');
      await reloadPosts();
    },

    onError: (err: Error) => {
      setError(err.message);
    },
  });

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
    },
  });

  function handleSave(event: FormEvent) {
    event.preventDefault();

    if (!canEdit) return;

    setError('');
    setMessage('');

    savePost.mutate({
      title: title.trim(),
      body: body.trim(),
      ...(accountId
        ? { socialAccountId: accountId }
        : {}),
    });
  }

  function startEditing(post: ContentPost) {
    setEditingId(post.id);
    setTitle(post.title);
    setBody(post.body);
    setAccountId(post.socialAccountId ?? '');

    setError('');
    setMessage('');

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  function handleSchedule(post: ContentPost) {
    const localValue = scheduleTimes[post.id];

    if (!localValue) {
      setError('Select a scheduling date and time.');
      return;
    }

    const date = new Date(localValue);

    if (Number.isNaN(date.getTime())) {
      setError('Invalid scheduling date.');
      return;
    }

    setError('');
    setMessage('');

    schedulePost.mutate({
      postId: post.id,
      scheduledAt: date.toISOString(),
    });
  }

  function handleDelete(post: ContentPost) {
    const confirmed = window.confirm(
      `Delete draft "${post.title}"?`,
    );

    if (!confirmed) return;

    setError('');
    setMessage('');
    deletePost.mutate(post.id);
  }

  if (workspaces.isPending) {
    return (
      <div className="panel">
        Loading your workspaces...
      </div>
    );
  }

  if (workspaces.isError) {
    return (
      <div className="panel text-red-600">
        {workspaces.error.message}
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

  const allPosts = posts.data ?? [];
  const drafts = allPosts.filter(
    (post) => post.status === 'DRAFT',
  );
  const scheduled = allPosts.filter(
    (post) => post.status === 'SCHEDULED',
  );

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-[#f47a4c]">
            CONTENT MANAGEMENT
          </p>

          <h1 className="mt-3 text-3xl font-semibold text-[#202532] sm:text-4xl">
            Content Studio
          </h1>

          <p className="mt-3 text-sm text-[#737986]">
            Create drafts and plan your content
            calendar from one place.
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
              setMessage('');
              setError('');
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

      <div className="grid gap-4 sm:grid-cols-3">
        {[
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
        ].map((item) => (
          <div
            key={item.label}
            className="panel"
          >
            <p className="text-3xl font-semibold text-[#202532]">
              {posts.isPending ? '—' : item.value}
            </p>

            <p className="mt-2 text-sm text-[#737986]">
              {item.label}
            </p>
          </div>
        ))}
      </div>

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
                Write content before adding it to
                your schedule.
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
                  setAccountId(
                    event.target.value,
                  )
                }
              >
                <option value="">
                  Choose later
                </option>

                {availableAccounts.map(
                  (account) => (
                    <option
                      key={account.id}
                      value={account.id}
                    >
                      {account.displayName} (
                      {account.provider})
                    </option>
                  ),
                )}
              </select>

              <p className="mt-2 text-xs text-[#8b929f]">
                A connected account is required
                before scheduling.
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

      <section className="panel">
        <div className="mb-6 flex items-center gap-3">
          <CalendarClock
            size={22}
            className="text-[#f47a4c]"
          />

          <div>
            <h2 className="text-xl font-semibold">
              Your content
            </h2>

            <p className="mt-1 text-sm text-[#737986]">
              Review drafts and scheduled posts.
            </p>
          </div>
        </div>

        {posts.isPending && (
          <p className="py-10 text-sm text-[#737986]">
            Loading content...
          </p>
        )}

        {posts.isError && (
          <p className="py-5 text-sm text-red-600">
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

                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  post.status === 'SCHEDULED'
                    ? 'bg-orange-50 text-orange-700'
                    : 'bg-[#f0f1f4] text-[#596171]'
                }`}>
                  {post.status === 'SCHEDULED'
                    ? 'Scheduled'
                    : 'Draft'}
                </span>
              </div>

              <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-[#4f5664]">
                {post.body}
              </p>

              <p className="mt-4 text-xs text-[#737986]">
                {formatDate(post.scheduledAt)}
              </p>

              {canEdit && (
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#ececf0] pt-4">
                  {post.status === 'DRAFT' ? (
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
                  ) : (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={
                        unschedulePost.isPending
                      }
                      onClick={() => {
                        setError('');
                        setMessage('');
                        unschedulePost.mutate(
                          post.id,
                        );
                      }}
                    >
                      <X size={15} />
                      Unschedule
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <p className="text-xs leading-6 text-[#8b929f]">
        Scheduled content is stored in PostPilot.
        Automatic publication to YouTube is not
        enabled yet.
      </p>
    </div>
  );
}
