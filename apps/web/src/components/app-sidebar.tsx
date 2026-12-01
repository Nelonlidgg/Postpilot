
'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Users,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';

const links = [
  {
    label: 'Overview',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Workspaces',
    href: '/workspaces',
    icon: Users,
  },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    try {
      await apiRequest('/api/auth/logout', {
        method: 'POST',
      });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  return (
    <aside className="flex w-full flex-col bg-[#252a33] text-white md:min-h-screen md:w-64">
      <div className="px-6 py-7">
        <Link
          href="/dashboard"
          className="text-2xl font-bold tracking-tight"
        >
          post<span className="text-[#ed754b]">pilot.</span>
        </Link>
        <p className="mt-1 text-xs text-white/45">
          CONTENT WORKSPACE
        </p>
      </div>

      <nav className="flex flex-wrap gap-1 px-3 pb-4 md:flex-col">
        {links.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm transition ${
                active
                  ? 'bg-white/10 font-semibold text-white'
                  : 'text-white/65 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}

        <div className="hidden px-4 pt-6 pb-2 text-xs text-white/35 md:block">
          COMING LATER
        </div>

        <div className="flex items-center gap-3 px-4 py-3 text-sm text-white/35">
          <CalendarDays size={18} />
          Content calendar
        </div>
      </nav>

      <div className="mt-auto border-t border-white/10 p-3">
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-sm text-white/65 hover:bg-white/5"
        >
          <LogOut size={18} />
          Sign out
        </button>
      </div>
    </aside>
  );
}
