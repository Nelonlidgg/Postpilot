
'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FolderPlus,
  Layers3,
  Mail,
  Rocket,
  UsersRound,
} from 'lucide-react';

import { ApiError, apiRequest } from '@/lib/api-client';
import type {
  CreatedInvitation,
  User,
  Workspace,
} from '@/lib/types';

const steps = ['Welcome', 'Workspace', 'Team', 'Done'];

export default function SetupPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(0);
  const [workspaceName, setWorkspaceName] = useState('');
  const [workspaceId, setWorkspaceId] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [inviteToken, setInviteToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const session = useQuery({
    queryKey: ['current-user'],
    queryFn: async () => {
      const data = await apiRequest<User | { user: User }>(
        '/api/backend/auth/me',
      );

      return 'user' in data ? data.user : data;
    },
    retry: false,
  });

  const existingWorkspaces = useQuery({
    queryKey: ['workspaces'],
    queryFn: () =>
      apiRequest<Workspace[]>('/api/backend/workspaces'),
    enabled: session.isSuccess,
    retry: false,
  });

  useEffect(() => {
    if (
      session.error instanceof ApiError &&
      session.error.status === 401
    ) {
      router.replace('/login');
    }
  }, [session.error, router]);

  useEffect(() => {
    if (
      existingWorkspaces.isSuccess &&
      existingWorkspaces.data.length > 0 &&
      !workspaceId
    ) {
      router.replace('/dashboard');
    }
  }, [existingWorkspaces.data, existingWorkspaces.isSuccess, workspaceId, router]);

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);

    try {
      const workspace = await apiRequest<{ id: string }>(
        '/api/backend/workspaces',
        {
          method: 'POST',
          body: JSON.stringify({
            name: workspaceName.trim(),
          }),
        },
      );

      setWorkspaceId(workspace.id);

      await queryClient.invalidateQueries({
        queryKey: ['workspaces'],
      });

      setStep(2);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create the workspace.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function inviteTeammate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!workspaceId) return;

    setError('');
    setBusy(true);

    try {
      const result = await apiRequest<CreatedInvitation>(
        `/api/backend/workspaces/${workspaceId}/invitations`,
        {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            role,
          }),
        },
      );

      setInviteToken(result.invitationToken);
      setStep(3);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create the invitation.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (session.isPending || existingWorkspaces.isPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-[#737986]">
        Preparing your setup...
      </div>
    );
  }

  if (session.isError || existingWorkspaces.isError) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-semibold">
          We couldn&apos;t load your account.
        </p>
        <p className="text-sm text-[#737986]">
          Your setup hasn&apos;t been changed.
        </p>
        <button
          className="btn-primary"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#fbfaf8] lg:grid lg:grid-cols-[35%_65%]">
      <aside className="relative flex flex-col overflow-hidden bg-[#151b2b] px-7 py-9 text-white sm:px-12 lg:min-h-dvh">
        <div className="absolute -right-40 top-32 h-96 w-96 rounded-full bg-[#f47a4c]/20 blur-[110px]" />

        <div className="relative text-[30px] font-extrabold tracking-[-0.05em]">
          post<span className="text-[#ff855c]">pilot.</span>
        </div>

        <div className="relative my-auto max-w-md py-12">
          <div className="mb-10 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#ff855c]/15">
            <Layers3 size={29} className="text-[#ff9974]" />
          </div>

          <p className="text-sm font-semibold tracking-widest text-[#ff9974]">
            YOUR CREATIVE SPACE
          </p>

          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
            Great content starts with an organized team.
          </h2>

          <p className="mt-5 text-sm leading-7 text-white/60">
            Create your space, bring your people together,
            and build a better publishing workflow.
          </p>

          <div className="mt-9 space-y-3">
            {[
              'Organize your work',
              'Collaborate with teammates',
              'Prepare for content scheduling',
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.05] px-4 py-3 text-sm text-white/80"
              >
                <CheckCircle2
                  size={18}
                  className="text-[#ff9974]"
                />
                {item}
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-white/35">
          A simpler way to create together.
        </p>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="border-b border-[#ebebef] bg-white px-6 py-5 sm:px-10">
          <div className="mx-auto flex max-w-[760px] items-center justify-between gap-4">
            <p className="text-sm font-semibold">
              Workspace setup
            </p>

            <span className="text-sm text-[#f47a4c]">
              {step + 1} of 4
            </span>
          </div>
        </header>

        <main className="flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[650px]">
            <div className="mb-7 flex items-center justify-between gap-1">
              {steps.map((label, index) => (
                <div key={label} className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        index <= step
                          ? 'bg-[#f47a4c] text-white'
                          : 'bg-[#eceef2] text-[#8f96a3]'
                      }`}
                    >
                      {index < step ? <Check size={15} /> : index + 1}
                    </div>

                    {index < steps.length - 1 && (
                      <div
                        className={`h-[2px] flex-1 ${
                          index < step
                            ? 'bg-[#f47a4c]'
                            : 'bg-[#e7e8ed]'
                        }`}
                      />
                    )}
                  </div>

                  <span className="text-xs text-[#737986]">
                    {label}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-[24px] border border-[#ebebef] bg-white p-6 shadow-[0_18px_70px_rgba(20,25,40,0.06)] sm:p-10">
              {error && (
                <p
                  role="alert"
                  className="mb-6 rounded-xl bg-red-50 p-4 text-sm text-red-700"
                >
                  {error}
                </p>
              )}

              {step === 0 && (
                <div>
                  <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fff0e9]">
                    <Rocket size={25} className="text-[#f47a4c]" />
                  </div>

                  <p className="text-xs font-semibold tracking-widest text-[#f47a4c]">
                    WELCOME TO POSTPILOT
                  </p>

                  <h1 className="mt-3 text-3xl font-semibold tracking-tight">
                    Let&apos;s get you set up.
                  </h1>

                  <p className="mt-4 leading-7 text-[#737986]">
                    Hi {session.data.name || 'there'}! We&apos;ll start
                    with your first workspace, then you can invite
                    someone to collaborate.
                  </p>

                  <button
                    className="btn-primary mt-9"
                    onClick={() => setStep(1)}
                  >
                    Get started
                    <ArrowRight size={17} />
                  </button>
                </div>
              )}

              {step === 1 && (
                <form onSubmit={createWorkspace}>
                  <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fff0e9]">
                    <FolderPlus size={25} className="text-[#f47a4c]" />
                  </div>

                  <h1 className="text-3xl font-semibold tracking-tight">
                    Name your workspace
                  </h1>

                  <p className="mt-3 leading-7 text-[#737986]">
                    Use your brand, business, or team name.
                    You can rename it later.
                  </p>

                  <label
                    htmlFor="workspaceName"
                    className="mt-8 mb-2 block text-sm font-semibold"
                  >
                    Workspace name
                  </label>

                  <input
                    id="workspaceName"
                    className="field"
                    placeholder="e.g. Studio North"
                    value={workspaceName}
                    onChange={(event) =>
                      setWorkspaceName(event.target.value)
                    }
                    minLength={2}
                    maxLength={80}
                    required
                  />

                  <div className="mt-8 flex items-center justify-between">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setStep(0)}
                    >
                      <ArrowLeft size={16} />
                      Back
                    </button>

                    <button
                      className="btn-primary"
                      disabled={busy}
                    >
                      {busy ? 'Creating...' : 'Create workspace'}
                      {!busy && <ArrowRight size={17} />}
                    </button>
                  </div>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={inviteTeammate}>
                  <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fff0e9]">
                    <UsersRound size={25} className="text-[#f47a4c]" />
                  </div>

                  <h1 className="text-3xl font-semibold tracking-tight">
                    Bring your team along
                  </h1>

                  <p className="mt-3 leading-7 text-[#737986]">
                    Your workspace is ready. Invite someone
                    now or add teammates later.
                  </p>

                  <label
                    htmlFor="inviteEmail"
                    className="mt-8 mb-2 block text-sm font-semibold"
                  >
                    Teammate&apos;s email
                  </label>

                  <input
                    id="inviteEmail"
                    type="email"
                    className="field"
                    placeholder="teammate@example.com"
                    value={email}
                    onChange={(event) =>
                      setEmail(event.target.value)
                    }
                    required
                  />

                  <label
                    htmlFor="inviteRole"
                    className="mt-5 mb-2 block text-sm font-semibold"
                  >
                    Workspace role
                  </label>

                  <select
                    id="inviteRole"
                    className="field"
                    value={role}
                    onChange={(event) =>
                      setRole(event.target.value as 'EDITOR' | 'VIEWER')
                    }
                  >
                    <option value="EDITOR">Editor</option>
                    <option value="VIEWER">Viewer</option>
                  </select>

                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setStep(3)}
                    >
                      Skip for now
                    </button>

                    <button
                      className="btn-primary"
                      disabled={busy}
                    >
                      <Mail size={16} />
                      {busy ? 'Creating...' : 'Create invitation'}
                    </button>
                  </div>
                </form>
              )}

              {step === 3 && (
                <div>
                  <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50">
                    <CheckCircle2 size={29} className="text-green-600" />
                  </div>

                  <h1 className="text-3xl font-semibold tracking-tight">
                    Your workspace is ready!
                  </h1>

                  <p className="mt-3 leading-7 text-[#737986]">
                    {workspaceName} is set up. You can now manage
                    your team and start exploring PostPilot.
                  </p>

                  {inviteToken && (
                    <div className="mt-6 rounded-xl border border-orange-200 bg-orange-50 p-4">
                      <p className="text-sm font-semibold">
                        Development invitation
                      </p>

                      <p className="mt-2 text-xs leading-5 text-[#737986]">
                        Email delivery hasn&apos;t been added yet.
                        Copy this token and share it privately
                        with the invited teammate.
                      </p>

                      <code className="mt-3 block break-all text-xs">
                        {inviteToken}
                      </code>

                      <button
                        type="button"
                        className="btn-secondary mt-4"
                        onClick={() =>
                          navigator.clipboard.writeText(inviteToken)
                        }
                      >
                        Copy invitation token
                      </button>
                    </div>
                  )}

                  <button
                    className="btn-primary mt-8"
                    onClick={() =>
                      router.replace(
                        `/workspaces?workspace=${workspaceId}`,
                      )
                    }
                  >
                    Open my workspace
                    <ArrowRight size={17} />
                  </button>
                </div>
              )}
            </div>

            <p className="mt-6 text-center text-xs text-[#9aa0aa]">
              Your progress is saved when a workspace is created.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
