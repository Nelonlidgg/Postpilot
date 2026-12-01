import Link from 'next/link';
import { BarChart3, CalendarDays, Layers3 } from 'lucide-react';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[#fcfaf8] xl:grid xl:grid-cols-[minmax(390px,42%)_minmax(0,1fr)]">
      <section className="relative flex min-h-dvh flex-col overflow-hidden bg-[#fcfaf8] px-5 py-5 sm:px-10 xl:h-dvh xl:px-10 xl:py-6">
        <Link
          href="/login"
          className="relative z-10 inline-flex items-center text-[2.5rem] font-extrabold tracking-[-0.04em] text-[#1e2430]"
        >
          post<span className="text-[#f47a4c]">pilot.</span>
        </Link>

        <div className="relative z-10 mx-auto flex w-full max-w-[440px] flex-1 items-center py-5 xl:py-3">
          {children}
        </div>

        <div className="pointer-events-none absolute -bottom-12 -left-12 h-44 w-80 rounded-[999px] bg-[radial-gradient(circle_at_center,rgba(244,122,76,0.16),rgba(244,122,76,0.06),transparent_72%)]" />
      </section>

      <aside className="relative hidden min-h-dvh overflow-x-hidden overflow-y-auto bg-[#111827] text-white xl:flex xl:h-dvh">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(244,122,76,0.42),transparent_26%),radial-gradient(circle_at_bottom_left,rgba(244,122,76,0.14),transparent_30%),linear-gradient(135deg,#151826_0%,#12192a_45%,#181a29_100%)]" />
        <div className="absolute inset-y-0 right-[-120px] top-[-100px] w-[420px] rotate-[18deg] rounded-full bg-[linear-gradient(180deg,rgba(244,122,76,0.35),rgba(244,122,76,0.06))] blur-2xl" />
        <div className="absolute bottom-[-140px] right-[-20px] h-[320px] w-[720px] rounded-[50%] bg-[linear-gradient(180deg,rgba(244,122,76,0.38),rgba(244,122,76,0.06))] blur-xl" />

        <div className="relative z-10 flex w-full min-w-0 flex-col px-8 py-6 2xl:px-12">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#f47a4c]/40 bg-white/5 px-4 py-2 text-sm text-white/85 backdrop-blur">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#f47a4c]" />
            The content scheduling platform
          </div>

          <div className="mt-10 max-w-2xl">
            <h2 className="text-[clamp(2.5rem,3.7vw,4rem)] font-semibold leading-[1.08] tracking-[-0.04em]">
              <span className="block text-white">Your content.</span>
              <span className="block bg-[linear-gradient(135deg,#ffb08e_0%,#f47a4c_45%,#ff8a5c_100%)] bg-clip-text text-transparent">
                On autopilot.
              </span>
            </h2>

            <p className="mt-6 max-w-xl text-lg leading-8 text-white/70">
              Plan, create, schedule, and publish content across all your
              channels — in one organized place.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-6 text-sm text-white/82">
              <div className="flex items-center gap-3">
                <CalendarDays size={18} className="text-[#ff9166]" />
                <span>Plan &amp; schedule</span>
              </div>

              <div className="h-5 w-px bg-white/15" />

              <div className="flex items-center gap-3">
                <Layers3 size={18} className="text-[#ff9166]" />
                <span>Stay organized</span>
              </div>

              <div className="h-5 w-px bg-white/15" />

              <div className="flex items-center gap-3">
                <BarChart3 size={18} className="text-[#ff9166]" />
                <span>Track performance</span>
              </div>
            </div>
          </div>

          <div className="relative mt-auto pt-12">
            <div className="relative mx-auto w-full max-w-[680px] rotate-[-3deg] rounded-[30px] border border-white/12 bg-[linear-gradient(180deg,rgba(19,24,37,0.96),rgba(18,22,35,0.94))] p-5 shadow-[0_20px_80px_rgba(0,0,0,0.38)]">
              <div className="flex items-center justify-between">
                <p className="text-2xl font-bold tracking-[-0.04em] text-white">
                  post<span className="text-[#f47a4c]">pilot.</span>
                </p>

                <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/80">
                  Jan 2025
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-[180px_minmax(0,1fr)]">
                <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
                  <div className="space-y-3 text-sm text-white/80">
                    <div className="rounded-xl bg-[#f47a4c]/22 px-3 py-2 text-white">
                      Calendar
                    </div>
                    <div className="px-3 py-2">Content</div>
                    <div className="px-3 py-2">Analytics</div>
                    <div className="px-3 py-2">Settings</div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-2xl font-semibold text-white">
                      Content Calendar
                    </h3>

                    <div className="text-sm text-white/55">
                      Mon &nbsp; Tue &nbsp; Wed &nbsp; Thu &nbsp; Fri
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-3">
                    <div className="h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.02]" />
                    <div className="h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.02]" />
                    <div className="h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.02]" />
                    <div className="relative h-16 2xl:h-20 rounded-2xl border border-[#f47a4c]/60 bg-[linear-gradient(180deg,rgba(244,122,76,0.18),rgba(255,255,255,0.03))] p-2 shadow-[0_0_0_1px_rgba(244,122,76,0.1)]">
                      <div className="h-full rounded-xl bg-[linear-gradient(180deg,#ffd1b5_0%,#f7b491_45%,#cd7250_100%)]" />
                    </div>
                    <div className="h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.02]" />

                    <div className="h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.02]" />
                    <div className="relative h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.04] p-2">
                      <div className="h-full rounded-xl bg-[linear-gradient(180deg,#dbe7f1_0%,#8c9fb8_45%,#4d6079_100%)]" />
                    </div>
                    <div className="h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.02]" />
                    <div className="h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.02]" />
                    <div className="relative h-16 2xl:h-20 rounded-2xl border border-white/8 bg-white/[0.04] p-2">
                      <div className="h-full rounded-xl bg-[linear-gradient(180deg,#f2ddcf_0%,#d7b39a_45%,#b48e75_100%)]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}