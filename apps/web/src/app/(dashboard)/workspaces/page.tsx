
'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  FolderPlus,
  Plus,
  UsersRound,
} from 'lucide-react';

import { WorkspacePanel } from '@/components/workspace-panel';
import { apiRequest } from '@/lib/api-client';

import type { Workspace } from '@/lib/types';

function WorkspaceContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const requestedId = searchParams.get('workspace');

  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const workspaces = useQuery({
    queryKey: ['workspaces'],
    queryFn: () =>
      apiRequest<Workspace[]>(
        '/api/backend/workspaces',
      ),
    retry: false,
  });

  const availableWorkspaces = workspaces.data ?? [];

  const activeWorkspaceId =
    availableWorkspaces.some(
      (item) => item.id === selectedId,
    )
      ? selectedId
      : requestedId &&
          availableWorkspaces.some(
            (item) => item.id === requestedId,
          )
        ? requestedId
        : (availableWorkspaces[0]?.id ?? '');

  const createWorkspace = useMutation({
    mutationFn: () =>
      apiRequest<{ id: string }>(
        '/api/backend/workspaces',
        {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
          }),
        },
      ),

    onSuccess: async (workspace) => {
      setSelectedId(workspace.id);
      setName('');
      setError('');
      setMessage('Workspace created.');

      await queryClient.invalidateQueries({
        queryKey: ['workspaces'],
      });
    },

    onError: (err: Error) => {
      setError(err.message);
      setMessage('');
    },
  });

  const joinWorkspace = useMutation({
    mutationFn: () =>
      apiRequest(
        '/api/backend/workspaces/invitations/accept',
        {
          method: 'POST',
          body: JSON.stringify({
            token: inviteToken.trim(),
          }),
        },
      ),

    onSuccess: async () => {
      setInviteToken('');
      setMessage('You joined the workspace.');
      setError('');

      await queryClient.invalidateQueries({
        queryKey: ['workspaces'],
      });
    },

    onError: (err: Error) => {
      setError(err.message);
      setMessage('');
    },
  });

  const selected = availableWorkspaces.find(
    (item) => item.id === activeWorkspaceId,
  );

  if (workspaces.isPending) {
    return (
      <p className="py-20 text-center text-sm text-[#737986]">
        Loading your workspaces...
      </p>
    );
  }

  if (workspaces.isError) {
    return (
      <div className="panel">
        <h1 className="text-xl font-semibold">
          Workspaces are unavailable
        </h1>

        <p className="mt-3 text-sm text-red-600">
          {workspaces.error.message}
        </p>

        <button
          type="button"
          className="btn-primary mt-5"
          onClick={() => workspaces.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <p className="text-xs font-bold tracking-[.15em] text-[#f47a4c]">
          COLLABORATION
        </p>

        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          Your workspaces
        </h1>

        <p className="mt-3 text-sm text-[#737986]">
          Manage your brands, teammates, and shared spaces.
        </p>
      </div>

      {message && (
        <p
          role="status"
          className="rounded-xl bg-green-50 p-4 text-sm text-green-800"
        >
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <section className="panel">
            <div className="mb-5 flex items-center gap-3">
              <UsersRound
                size={19}
                className="text-[#f47a4c]"
              />

              <h2 className="font-semibold">
                Workspace list
              </h2>
            </div>

            <div className="space-y-2">
              {availableWorkspaces.map((workspace) => (
                <button
                  key={workspace.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(workspace.id);
                    setMessage('');
                    setError('');
                  }}
                  className={`w-full rounded-xl px-4 py-3 text-left transition ${
                    activeWorkspaceId === workspace.id
                      ? 'bg-[#fff0e9] ring-1 ring-[#f47a4c]/30'
                      : 'bg-[#f8f9fb] hover:bg-[#f1f2f5]'
                  }`}
                >
                  <p className="font-semibold">
                    {workspace.name}
                  </p>

                  <p className="mt-1 text-xs text-[#737986]">
                    {workspace.role.toLowerCase()}
                  </p>
                </button>
              ))}
            </div>

            {availableWorkspaces.length === 0 && (
              <p className="text-sm text-[#737986]">
                No workspaces yet.
              </p>
            )}
          </section>

          <section className="panel">
            <div className="mb-4 flex items-center gap-3">
              <FolderPlus
                size={19}
                className="text-[#f47a4c]"
              />

              <h2 className="font-semibold">
                Create workspace
              </h2>
            </div>

            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                setError('');
                setMessage('');
                createWorkspace.mutate();
              }}
            >
              <label
                className="block text-sm font-medium"
                htmlFor="newWorkspace"
              >
                Workspace name
              </label>

              <input
                id="newWorkspace"
                className="field"
                placeholder="e.g. Creative Studio"
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                minLength={2}
                maxLength={80}
                required
              />

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={createWorkspace.isPending}
              >
                <Plus size={16} />
                {createWorkspace.isPending
                  ? 'Creating...'
                  : 'Create'}
              </button>
            </form>
          </section>

          <section className="panel">
            <h2 className="font-semibold">
              Join a workspace
            </h2>

            <p className="mt-2 text-sm text-[#737986]">
              Have an invitation token? Enter it below.
            </p>

            <form
              className="mt-4 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                setError('');
                setMessage('');
                joinWorkspace.mutate();
              }}
            >
              <input
                aria-label="Invitation token"
                className="field"
                placeholder="Invitation token"
                value={inviteToken}
                onChange={(event) =>
                  setInviteToken(event.target.value)
                }
                required
              />

              <button
                type="submit"
                className="btn-secondary w-full"
                disabled={joinWorkspace.isPending}
              >
                {joinWorkspace.isPending
                  ? 'Joining...'
                  : 'Join workspace'}
              </button>
            </form>
          </section>
        </aside>

        <div className="min-w-0">
          {selected ? (
            <div className="rounded-[20px] border border-[#eaebef] bg-white p-5 shadow-sm sm:p-7">
              <WorkspacePanel
                key={selected.id}
                workspace={selected}
                onDeleted={async () => {
                  setSelectedId('');
                  setMessage('Workspace deleted.');

                  await queryClient.invalidateQueries({
                    queryKey: ['workspaces'],
                  });
                }}
              />
            </div>
          ) : (
            <div className="flex min-h-[380px] flex-col items-center justify-center rounded-[20px] border border-[#eaebef] bg-white p-8 text-center">
              <FolderPlus
                size={32}
                className="text-[#f47a4c]"
              />

              <h2 className="mt-5 text-xl font-semibold">
                Your next workspace starts here.
              </h2>

              <p className="mt-3 max-w-sm text-sm leading-6 text-[#737986]">
                Create a workspace or join an existing team
                to manage its members and settings.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function WorkspacesPage() {
  return (
    <Suspense
      fallback={
        <p className="py-20 text-center text-sm text-[#737986]">
          Loading workspaces...
        </p>
      }
    >
      <WorkspaceContent />
    </Suspense>
  );
}
