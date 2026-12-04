
'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Link2,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Trash2,
  Video,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';

import type {
  SocialAccount,
  SocialConnectResponse,
  Workspace,
} from '@/lib/types';

function SocialAccountsContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [selectedWorkspaceId, setSelectedWorkspaceId] =
    useState('');

  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  const requestedWorkspaceId =
    searchParams.get('workspace');

  const workspaces = useQuery({
    queryKey: ['workspaces'],
    queryFn: () =>
      apiRequest<Workspace[]>(
        '/api/backend/workspaces',
      ),
    retry: false,
  });

  const availableWorkspaces = workspaces.data ?? [];

  const workspaceId =
    availableWorkspaces.some(
      (item) => item.id === selectedWorkspaceId,
    )
      ? selectedWorkspaceId
      : availableWorkspaces.some(
            (item) => item.id === requestedWorkspaceId,
          )
        ? requestedWorkspaceId!
        : (availableWorkspaces[0]?.id ?? '');

  const selectedWorkspace =
    availableWorkspaces.find(
      (item) => item.id === workspaceId,
    );

  const canManage =
    selectedWorkspace?.role === 'OWNER';

  const accounts = useQuery({
    queryKey: ['social-accounts', workspaceId],
    queryFn: () =>
      apiRequest<SocialAccount[]>(
        `/api/backend/social-accounts/workspaces/${workspaceId}`,
      ),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const connect = useMutation({
    mutationFn: () =>
      apiRequest<SocialConnectResponse>(
        `/api/backend/social-accounts/workspaces/${workspaceId}/youtube/connect`,
        {
          method: 'POST',
        },
      ),

    onSuccess: ({ authorizationUrl }) => {
      let url: URL;

      try {
        url = new URL(authorizationUrl);
      } catch {
        setActionError(
          'The authorization URL is invalid.',
        );
        return;
      }

      if (
        url.protocol !== 'https:' ||
        url.hostname !== 'accounts.google.com'
      ) {
        setActionError(
          'The authorization destination is invalid.',
        );
        return;
      }

      window.location.assign(url.toString());
    },

    onError: (error: Error) => {
      setActionError(error.message);
    },
  });

  const refresh = useMutation({
    mutationFn: (accountId: string) =>
      apiRequest(
        `/api/backend/social-accounts/workspaces/${workspaceId}/${accountId}/refresh`,
        {
          method: 'POST',
        },
      ),

    onSuccess: async () => {
      setActionMessage('Connection refreshed.');
      setActionError('');

      await queryClient.invalidateQueries({
        queryKey: ['social-accounts', workspaceId],
      });
    },

    onError: (error: Error) => {
      setActionError(error.message);
    },
  });

  const disconnect = useMutation({
    mutationFn: (accountId: string) =>
      apiRequest(
        `/api/backend/social-accounts/workspaces/${workspaceId}/${accountId}`,
        {
          method: 'DELETE',
        },
      ),

    onSuccess: async () => {
      setActionMessage('Social account disconnected.');
      setActionError('');

      await queryClient.invalidateQueries({
        queryKey: ['social-accounts', workspaceId],
      });
    },

    onError: (error: Error) => {
      setActionError(error.message);
    },
  });

  function beginConnection() {
    if (!canManage || !workspaceId) return;

    setActionError('');
    setActionMessage('');
    connect.mutate();
  }

  function confirmDisconnect(account: SocialAccount) {
    if (!canManage) return;

    const confirmed = window.confirm(
      `Disconnect ${account.displayName} from this workspace? This may revoke Google authorization for other connections using the same grant.`,
    );

    if (!confirmed) return;

    setActionError('');
    setActionMessage('');
    disconnect.mutate(account.id);
  }

  const success = searchParams.get('connected');
  const callbackError = searchParams.get('error');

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
        <h1 className="text-lg font-semibold">
          Workspaces could not be loaded
        </h1>

        <p className="mt-3 text-sm text-red-600">
          {workspaces.error.message}
        </p>

        <button
          type="button"
          className="btn-secondary mt-5"
          onClick={() => workspaces.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (availableWorkspaces.length === 0) {
    return (
      <div className="panel text-center">
        <Link2
          size={32}
          className="mx-auto text-[#f47a4c]"
        />

        <h1 className="mt-4 text-xl font-semibold">
          Create a workspace first
        </h1>

        <p className="mt-3 text-sm text-[#737986]">
          Social accounts belong to a workspace.
          Set up your first workspace before connecting
          a channel.
        </p>

        <a
          href="/setup"
          className="btn-primary mt-6"
        >
          Create workspace
          <ArrowRight size={17} />
        </a>
      </div>
    );
  }

  const connectedAccounts = accounts.data ?? [];

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-[#f47a4c]">
            CHANNEL MANAGEMENT
          </p>

          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#202532] sm:text-4xl">
            Social accounts
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#737986]">
            Connect your channels to PostPilot and
            organize them under the right workspace.
          </p>
        </div>

        <div>
          <label
            htmlFor="socialWorkspace"
            className="mb-2 block text-xs font-semibold text-[#737986]"
          >
            ACTIVE WORKSPACE
          </label>

          <select
            id="socialWorkspace"
            className="field min-w-[220px]"
            value={workspaceId}
            onChange={(event) => {
              setSelectedWorkspaceId(event.target.value);
              setActionError('');
              setActionMessage('');
            }}
          >
            {availableWorkspaces.map((workspace) => (
              <option
                key={workspace.id}
                value={workspace.id}
              >
                {workspace.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {(callbackError || actionError) && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle
            size={19}
            className="shrink-0"
          />

          <span>
            {actionError || callbackError}
          </span>
        </div>
      )}

      {(success === 'youtube' || actionMessage) && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-green-100 bg-green-50 p-4 text-sm text-green-800"
        >
          <CheckCircle2
            size={19}
            className="shrink-0"
          />

          <span>
            {actionMessage ||
              'YouTube connected successfully.'}
          </span>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="panel">
          <Link2
            size={21}
            className="text-[#f47a4c]"
          />

          <p className="mt-5 text-3xl font-semibold">
            {accounts.isSuccess
              ? connectedAccounts.length
              : '—'}
          </p>

          <p className="mt-1 text-sm text-[#737986]">
            Connected channels
          </p>
        </div>

        <div className="panel">
          <ShieldCheck
            size={21}
            className="text-[#f47a4c]"
          />

          <p className="mt-5 text-lg font-semibold">
            Workspace protected
          </p>

          <p className="mt-1 text-sm text-[#737986]">
            Access controlled by workspace membership
          </p>
        </div>

        <div className="panel sm:col-span-2 xl:col-span-1">
          <Video
            size={21}
            className="text-[#f47a4c]"
          />

          <p className="mt-5 text-lg font-semibold">
            YouTube integration
          </p>

          <p className="mt-1 text-sm text-[#737986]">
            Read-only channel connection
          </p>
        </div>
      </section>

      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              Connected channels
            </h2>

            <p className="mt-2 text-sm text-[#737986]">
              Accounts authorized for this workspace.
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => accounts.refetch()}
            disabled={accounts.isFetching}
          >
            <RefreshCcw size={16} />
            Refresh list
          </button>
        </div>

        {accounts.isPending && (
          <p className="py-12 text-center text-sm text-[#737986]">
            Loading connected accounts...
          </p>
        )}

        {accounts.isError && (
          <div className="mt-6 rounded-xl bg-red-50 p-5">
            <p className="text-sm text-red-700">
              {accounts.error.message}
            </p>

            <button
              type="button"
              className="btn-secondary mt-4"
              onClick={() => accounts.refetch()}
            >
              Try again
            </button>
          </div>
        )}

        {accounts.isSuccess &&
          connectedAccounts.length === 0 && (
            <div className="mt-6 rounded-2xl border border-dashed border-[#e8e9ed] bg-[#fbfbfc] px-6 py-12 text-center">
              <Link2
                size={30}
                className="mx-auto text-[#f47a4c]"
              />

              <h3 className="mt-5 text-lg font-semibold">
                No social accounts yet
              </h3>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#737986]">
                Connect your first channel below.
                It will appear here once Google
                authorization succeeds.
              </p>
            </div>
          )}

        {accounts.isSuccess &&
          connectedAccounts.length > 0 && (
            <div className="mt-6 divide-y divide-[#ececf0]">
              {connectedAccounts.map((account) => (
                <div
                  key={account.id}
                  className="flex flex-wrap items-center gap-4 py-5"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#fff0e9]">
                    <Video
                      size={24}
                      className="text-[#ef693b]"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {account.displayName}
                    </p>

                    <p className="mt-1 text-xs text-[#737986]">
                      {account.provider} ·{' '}
                      {account.status.toLowerCase()}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {account.status === 'CONNECTED' ? (
                      <span className="rounded-full bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">
                        Connected
                      </span>
                    ) : (
                      <span className="rounded-full bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700">
                        Reconnection needed
                      </span>
                    )}

                    {canManage && (
                      <>
                        {account.status !== 'CONNECTED' && (
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={connect.isPending}
                            onClick={beginConnection}
                          >
                            Reconnect
                          </button>
                        )}

                        {account.status === 'CONNECTED' && (
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={refresh.isPending}
                            onClick={() => {
                              setActionError('');
                              setActionMessage('');
                              refresh.mutate(account.id);
                            }}
                          >
                            <RefreshCcw size={15} />
                            Refresh token
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={disconnect.isPending}
                          onClick={() =>
                            confirmDisconnect(account)
                          }
                        >
                          <Trash2 size={15} />
                          Disconnect
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
      </section>

      <section className="panel">
        <div className="mb-6">
          <h2 className="text-xl font-semibold">
            Connect a platform
          </h2>

          <p className="mt-2 text-sm text-[#737986]">
            Choose a social network to authorize.
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#e8e9ed] p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#fff0e9]">
              <Video
                size={25}
                className="text-[#ef693b]"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">
                YouTube
              </h3>

              <p className="mt-1 text-sm text-[#737986]">
                Authorize your YouTube channel
                using Google.
              </p>
            </div>

            {canManage ? (
              <button
                type="button"
                className="btn-primary"
                onClick={beginConnection}
                disabled={
                  connect.isPending ||
                  disconnect.isPending
                }
              >
                <Plus size={16} />
                {connect.isPending
                  ? 'Connecting...'
                  : 'Connect YouTube'}
                <ExternalLink size={15} />
              </button>
            ) : (
              <span className="text-xs text-[#9399a5]">
                Owner access required
              </span>
            )}
          </div>

          {[
            {
              label: 'Instagram',
              description:
                'Professional account integration is planned.',
            },
            {
              label: 'TikTok',
              description:
                'Integration requires additional provider setup.',
            },
          ].map((platform) => (
            <div
              key={platform.label}
              className="flex items-center gap-4 rounded-2xl border border-[#e8e9ed] bg-[#fcfcfd] p-5"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f0f1f4] text-[#858b99]">
                <Link2 size={21} />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">
                  {platform.label}
                </h3>

                <p className="mt-1 text-sm text-[#737986]">
                  {platform.description}
                </p>
              </div>

              <span className="rounded-full bg-[#f1f2f5] px-3 py-2 text-xs text-[#858b99]">
                Coming soon
              </span>
            </div>
          ))}
        </div>
      </section>

      <p className="text-xs leading-6 text-[#8d94a1]">
        PostPilot currently requests read-only YouTube
        access. Publishing, analytics, Instagram, and
        TikTok connections will be introduced in future
        phases.
      </p>
    </div>
  );
}

export default function SocialAccountsPage() {
  return (
    <Suspense
      fallback={
        <div className="panel">
          Loading social accounts...
        </div>
      }
    >
      <SocialAccountsContent />
    </Suspense>
  );
}
