
import { Suspense } from 'react';

import { AuthForm } from '@/components/auth-form';

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full animate-pulse">
          <div className="h-8 w-36 rounded-lg bg-gray-100" />
          <div className="mt-6 h-12 w-3/4 rounded-lg bg-gray-100" />
          <div className="mt-10 h-14 rounded-xl bg-gray-100" />
          <div className="mt-5 h-14 rounded-xl bg-gray-100" />
        </div>
      }
    >
      <AuthForm mode="login" />
    </Suspense>
  );
}