
'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from 'lucide-react';

import { apiRequest } from '@/lib/api-client';

type Mode = 'login' | 'register';

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isRegistering = mode === 'register';

  const justRegistered =
    !isRegistering && searchParams.get('registered') === '1';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setError('');
    setPending(true);

    try {
      if (isRegistering) {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
          }),
        });

        router.push('/login?registered=1');
        return;
      }

      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Try again.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="w-full">
      {justRegistered && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800"
        >
          Account created. Please sign in.
        </p>
      )}

      <p className="text-xs font-bold tracking-[0.17em] text-[#f47a4c] uppercase">
        {isRegistering ? 'Get started' : 'Welcome back'}
      </p>

      <h1 className="mt-2 text-[clamp(28px,2.6vw,39px)] leading-tight font-semibold tracking-[-0.045em] text-[#202532]">
        {isRegistering
          ? 'Create your account'
          : 'Sign in to PostPilot'}
      </h1>

      <p className="mt-2 text-sm text-[#737986]">
        {isRegistering
          ? 'Start planning and creating with your team.'
          : 'Pick up where you left off.'}
      </p>

      <form
        className="mt-6 space-y-4"
        onSubmit={handleSubmit}
      >
        {isRegistering && (
          <div>
            <label
              htmlFor="name"
              className="mb-2 block text-sm font-semibold text-[#202532]"
            >
              Full name
            </label>

            <div className="relative">
              <UserRound
                size={18}
                className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#99a1ad]"
              />

              <input
                id="name"
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                className="h-12 w-full rounded-xl border border-[#e5e7eb] bg-white pr-4 pl-12 text-sm text-[#202532] outline-none focus:border-[#f47a4c] focus:ring-3 focus:ring-[#f47a4c]/10"
                placeholder="Your full name"
                autoComplete="name"
                required
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-2 block text-sm font-semibold text-[#202532]"
          >
            Email address
          </label>

          <div className="relative">
            <Mail
              size={18}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#99a1ad]"
            />

            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              className="h-12 w-full rounded-xl border border-[#e5e7eb] bg-white pr-4 pl-12 text-sm text-[#202532] outline-none focus:border-[#f47a4c] focus:ring-3 focus:ring-[#f47a4c]/10"
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-2 block text-sm font-semibold text-[#202532]"
          >
            Password
          </label>

          <div className="relative">
            <LockKeyhole
              size={18}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#99a1ad]"
            />

            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) =>
                setPassword(event.target.value)
              }
              className="h-12 w-full rounded-xl border border-[#e5e7eb] bg-white pr-12 pl-12 text-sm text-[#202532] outline-none focus:border-[#f47a4c] focus:ring-3 focus:ring-[#f47a4c]/10"
              placeholder={
                isRegistering
                  ? 'Create a password'
                  : 'Enter your password'
              }
              autoComplete={
                isRegistering
                  ? 'new-password'
                  : 'current-password'
              }
              minLength={8}
              required
            />

            <button
              type="button"
              aria-label={
                showPassword
                  ? 'Hide password'
                  : 'Show password'
              }
              onClick={() =>
                setShowPassword((current) => !current)
              }
              className="absolute top-1/2 right-4 -translate-y-1/2 text-[#99a1ad] hover:text-[#202532]"
            >
              {showPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-2 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#ff9469] to-[#ef693b] text-sm font-semibold text-white shadow-[0_8px_20px_rgba(244,122,76,0.18)] transition hover:brightness-105 disabled:opacity-60"
        >
          {pending
            ? isRegistering
              ? 'Creating account...'
              : 'Signing in...'
            : isRegistering
              ? 'Create account'
              : 'Sign in to PostPilot'}

          {!pending && <ArrowRight size={18} />}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#737986]">
        {isRegistering
          ? 'Already have an account?'
          : "Don't have an account?"}{' '}
        <Link
          href={isRegistering ? '/login' : '/register'}
          className="font-semibold text-[#f47a4c] hover:underline"
        >
          {isRegistering ? 'Sign in' : 'Create one'}
        </Link>
      </p>
    </div>
  );
}
