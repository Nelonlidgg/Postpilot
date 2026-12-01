
'use client';

import { FormEvent, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { apiRequest } from '@/lib/api-client';

import type {
  CreatedInvitation,
  Invitation,
  Member,
  Workspace,
  WorkspaceRole,
} from '@/lib/types';

type Props = {
  workspace: Workspace;
  onDeleted: () => void;
};

export function WorkspacePanel({
  workspace,
  onDeleted,
}: Props) {
  const queryClient = useQueryClient();
  const isOwner = workspace.role === 'OWNER';
  const base = `/api/backend/workspaces/${workspace.id}`;

  const [name, setName] = useState(workspace.name);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] =
    useState<WorkspaceRole>('VIEWER');
  const [invitationToken, setInvitationToken] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const members = useQuery({
    queryKey: ['members', workspace.id],
    queryFn: () =>
      apiRequest<Member[]>(`${base}/members`),
  });

  const invitations = useQuery({
    queryKey: ['invitations', workspace.id],
    queryFn: () =>
      apiRequest<Invitation[]>(`${base}/invitations`),
    enabled: isOwner,
  });

  async function refreshWorkspace() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['workspaces'],
      }),
      queryClient.invalidateQueries({
        queryKey: ['members', workspace.id],
      }),
      queryClient.invalidateQueries({
        queryKey: ['invitations', workspace.id],
      }),
    ]);
  }

  const rename = useMutation({
    mutationFn: () =>
      apiRequest(`${base}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim() }),
      }),
    onSuccess: async () => {
      setError('');
      setMessage('Workspace renamed.');
      await refreshWorkspace();
    },
    onError: showError,
  });

  const invite = useMutation({
    mutationFn: () =>
      apiRequest<CreatedInvitation>(
        `${base}/invitations`,
        {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            role: inviteRole,
          }),
        },
      ),
    onSuccess: async (result) => {
      setError('');
      setMessage('Invitation created.');
      setInvitationToken(result.invitationToken);
      setEmail('');
      await refreshWorkspace();
    },
    onError: showError,
  });

  const changeRole = useMutation({
    mutationFn: ({
      userId,
      role,
    }: {
      userId: string;
      role: 'EDITOR' | 'VIEWER';
    }) =>
      apiRequest(`${base}/members/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
    onSuccess: refreshWorkspace,
    onError: showError,
  });

  const removeMember = useMutation({
    mutationFn: (userId: string) =>
      apiRequest(`${base}/members/${userId}`, {
        method: 'DELETE',
      }),
    onSuccess: refreshWorkspace,
    onError: showError,
  });

  const cancelInvitation = useMutation({
    mutationFn: (invitationId: string) =>
      apiRequest(`${base}/invitations/${invitationId}`, {
        method: 'DELETE',
      }),
    onSuccess: refreshWorkspace,
    onError: showError,
  });

  const removeWorkspace = useMutation({
    mutationFn: () =>
      apiRequest(base, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['workspaces'],
      });
      onDeleted();
    },
    onError: showError,
  });

  function showError(error: Error) {
    setMessage('');
    setError(error.message);
  }

  function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    invite.mutate();
  }

  async function handleDelete() {
    const confirmed = window.confirm(
      `Delete "${workspace.name}"? This cannot be undone.`,
    );

    if (confirmed) {
      removeWorkspace.mutate();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">
          {workspace.name}
        </h2>
        <p className="mt-1 text-sm text-[#737986]">
          Your role: {workspace.role}
        </p>
      </div>

      {message && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {message}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {isOwner && (
        <section className="panel">
          <h3 className="text-lg font-semibold">
            Workspace settings
          </h3>

          <form
            className="mt-5 flex flex-col gap-3 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              rename.mutate();
            }}
          >
            <input
              className="field"
              value={name}
              onChange={(event) =>
                setName(event.target.value)
              }
              minLength={2}
              maxLength={80}
              required
            />

            <button
              className="btn-primary shrink-0"
              disabled={rename.isPending}
            >
              Save name
            </button>
          </form>
        </section>
      )}

      <section className="panel">
        <h3 className="text-lg font-semibold">
          Team members
        </h3>

        {members.isPending && (
          <p className="mt-4 text-sm text-[#737986]">
            Loading members...
          </p>
        )}

        {members.isError && (
          <p className="mt-4 text-sm text-red-600">
            Could not load members.
          </p>
        )}

        <div className="mt-4 divide-y divide-[#e6e7ea]">
          {members.data?.map((member) => (
            <div
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-3 py-4"
            >
              <div>
                <p className="font-medium">
                  {member.user.name || member.user.email}
                </p>

                <p className="text-sm text-[#737986]">
                  {member.user.email}
                </p>
              </div>

              <div className="flex items-center gap-3">
                {isOwner && member.role !== 'OWNER' ? (
                  <>
                    <select
                      className="field"
                      aria-label={`Role for ${member.user.email}`}
                      value={member.role}
                      disabled={changeRole.isPending}
                      onChange={(event) =>
                        changeRole.mutate({
                          userId: member.user.id,
                          role: event.target.value as
                            | 'EDITOR'
                            | 'VIEWER',
                        })
                      }
                    >
                      <option value="EDITOR">Editor</option>
                      <option value="VIEWER">Viewer</option>
                    </select>

                    <button
                      type="button"
                      className="text-sm text-red-600"
                      disabled={removeMember.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Remove ${member.user.email}?`,
                          )
                        ) {
                          removeMember.mutate(member.user.id);
                        }
                      }}
                    >
                      Remove
                    </button>
                  </>
                ) : (
                  <span className="rounded-lg bg-[#f4f4f5] px-3 py-2 text-xs font-semibold">
                    {member.role}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {isOwner && (
        <section className="panel">
          <h3 className="text-lg font-semibold">
            Invite someone
          </h3>

          <p className="mt-2 text-sm text-[#737986]">
            Invite a teammate using their registered email address.
          </p>

          <form
            className="mt-5 space-y-3"
            onSubmit={handleInvite}
          >
            <input
              className="field"
              type="email"
              placeholder="teammate@example.com"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              required
            />

            <div className="flex flex-wrap gap-3">
              <select
                className="field sm:max-w-40"
                value={inviteRole}
                onChange={(event) =>
                  setInviteRole(
                    event.target.value as WorkspaceRole,
                  )
                }
              >
                <option value="VIEWER">Viewer</option>
                <option value="EDITOR">Editor</option>
              </select>

              <button
                className="btn-primary"
                disabled={invite.isPending}
              >
                Create invitation
              </button>
            </div>
          </form>

          {invitationToken && (
            <div className="mt-5 rounded-xl bg-[#fff5ed] p-4">
              <p className="text-sm font-semibold">
                Development invitation token
              </p>

              <p className="mt-1 text-xs text-[#737986]">
                Copy this token and send it privately to
                the invited teammate. It will not appear
                in the invitation list later.
              </p>

              <code className="mt-3 block break-all text-xs">
                {invitationToken}
              </code>

              <button
                type="button"
                className="btn-secondary mt-3"
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    invitationToken,
                  );
                  setMessage('Invitation token copied.');
                }}
              >
                Copy token
              </button>
            </div>
          )}

          <h4 className="mt-8 font-semibold">
            Pending invitations
          </h4>

          {invitations.isPending && (
            <p className="mt-3 text-sm text-[#737986]">
              Loading invitations...
            </p>
          )}

          {invitations.isError && (
            <p className="mt-3 text-sm text-red-600">
              Could not load invitations.
            </p>
          )}

          {invitations.data?.length === 0 && (
            <p className="mt-3 text-sm text-[#737986]">
              No pending invitations.
            </p>
          )}

          {invitations.data?.map((invitation) => (
            <div
              key={invitation.id}
              className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#e6e7ea] pt-3 text-sm"
            >
              <div>
                <p>{invitation.email}</p>
                <p className="text-xs text-[#737986]">
                  {invitation.role}
                </p>
              </div>

              <button
                type="button"
                className="text-red-600"
                disabled={cancelInvitation.isPending}
                onClick={() =>
                  cancelInvitation.mutate(invitation.id)
                }
              >
                Cancel
              </button>
            </div>
          ))}
        </section>
      )}

      {isOwner && (
        <section className="panel border-red-200">
          <h3 className="font-semibold text-red-700">
            Danger zone
          </h3>

          <p className="mt-2 text-sm text-[#737986]">
            Deleting a workspace removes its members and
            invitations. This action cannot be undone.
          </p>

          <button
            type="button"
            className="mt-4 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700"
            disabled={removeWorkspace.isPending}
            onClick={handleDelete}
          >
            Delete workspace
          </button>
        </section>
      )}
    </div>
  );
}
