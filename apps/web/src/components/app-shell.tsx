
'use client';

import Link from 'next/link';

import {
  usePathname,
  useRouter,
} from 'next/navigation';

import {
  CalendarDays,
  ChevronRight,
  CircleHelp,
  FilePenLine,
  FolderKanban,
  LayoutDashboard,
  Link2,
  ListFilter,
  LogOut,
  Plus,
  Settings2,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';

import type {
  User,
  Workspace,
} from '@/lib/types';

type Props = {
  user: User;
  workspaces: Workspace[];
  children: React.ReactNode;
};

// ---------------------------------------------
// APPLICATION NAVIGATION
// ---------------------------------------------

const navigation = [
  {
    label: 'Overview',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Workspaces',
    href: '/workspaces',
    icon: FolderKanban,
  },
  {
    label: 'Social accounts',
    href: '/social-accounts',
    icon: Link2,
  },
  {
    label: 'Content Studio',
    href: '/content',
    icon: FilePenLine,
  },
  {
    label: 'Calendar',
    href: '/calendar',
    icon: CalendarDays,
  },
  {
    label: 'Content Explorer',
    href: '/explore',
    icon: ListFilter,
  },
];

export function AppShell({
  user,
  workspaces,
  children,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    try {
      await apiRequest(
        '/api/auth/logout',
        {
          method: 'POST',
        },
      );
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7f8fa] lg:flex">

      {/* SIDEBAR */}

      <aside className="flex w-full shrink-0 flex-col bg-[#151b2b] text-white lg:min-h-dvh lg:w-[238px]">

        {/* BRAND */}

        <div className="border-b border-white/10 px-6 py-6">
          <Link
            href="/dashboard"
            className="text-[27px] font-extrabold tracking-[-0.055em]"
          >
            post
            <span className="text-[#ff855c]">
              pilot.
            </span>
          </Link>

          <p className="mt-1 text-[10px] tracking-[.18em] text-white/40">
            CREATOR WORKSPACE
          </p>
        </div>

        {/* NAVIGATION */}

        <div className="px-3 py-6">
          <p className="mb-3 px-3 text-[10px] font-semibold tracking-[.15em] text-white/40">
            WORKSPACE
          </p>

          <nav className="space-y-1">
            {navigation.map(
              ({
                label,
                href,
                icon: Icon,
              }) => {
                const active =
                  pathname === href;

                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={
                      active
                        ? 'page'
                        : undefined
                    }
                    className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition ${
                      active
                        ? 'bg-[#ff855c] font-semibold text-white'
                        : 'text-white/65 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon size={18} />

                    {label}

                    {active && (
                      <ChevronRight
                        size={14}
                        className="ml-auto"
                      />
                    )}
                  </Link>
                );
              },
            )}
          </nav>

          {/* FUTURE FEATURES */}

          <div className="mt-8 border-t border-white/10 pt-6">
            <p className="mb-3 px-3 text-[10px] font-semibold tracking-[.15em] text-white/40">
              COMING SOON
            </p>

            <div className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-white/35">
              <Settings2 size={18} />
              Integrations
            </div>
          </div>
        </div>

        {/* SIGNED-IN USER */}

        <div className="mt-auto border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/[.06] p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ff855c] font-bold">
              {(user.name || user.email)[0]
                ?.toUpperCase()}
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {user.name ||
                  'PostPilot user'}
              </p>

              <p className="truncate text-xs text-white/50">
                {user.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/65 hover:bg-white/10"
          >
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </aside>

      {/* MAIN AREA */}

      <div className="min-w-0 flex-1">

        {/* WORKSPACE HEADER */}

        <header className="border-b border-[#e9e9ed] bg-white">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 lg:px-7">
            <span className="mr-2 text-[11px] font-semibold tracking-wider text-[#8b929f]">
              WORKSPACES
            </span>

            {workspaces.map(
              (workspace) => (
                <Link
                  key={workspace.id}
                  href={`/workspaces?workspace=${workspace.id}`}
                  className="flex max-w-[190px] items-center gap-2 rounded-xl border border-[#e7e8ed] bg-[#fbfbfc] px-3 py-2 text-sm font-medium text-[#354052] hover:border-[#f47a4c]"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#ff855c]" />

                  <span className="truncate">
                    {workspace.name}
                  </span>
                </Link>
              ),
            )}

            <Link
              href="/workspaces"
              aria-label="Manage or create a workspace"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-dashed border-[#d5d8df] hover:border-[#f47a4c]"
            >
              <Plus size={17} />
            </Link>

            <div className="ml-auto flex items-center gap-3">
              <CircleHelp
                size={18}
                className="text-[#a0a5af]"
              />

              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fff0e9] text-sm font-bold text-[#e66e45]">
                {(user.name || user.email)[0]
                  ?.toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        {/* CURRENT PAGE */}

        <main className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
