'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/AuthContext';

export default function Home() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && user) {
      router.replace('/dashboard');
    }
  }, [isLoading, user, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="text-4xl font-bold text-brand-700">Chat With Your Documents</h1>
      <p className="max-w-xl text-slate-600">
        Upload contracts, policies, manuals or reports and ask questions in plain language.
        Every answer is grounded in your documents and cites exactly where it came from.
      </p>
      <div className="flex gap-3">
        <Link href="/signup" className="rounded-md bg-brand-500 px-5 py-2.5 font-medium text-white hover:bg-brand-600">
          Get started
        </Link>
        <Link href="/login" className="rounded-md border border-slate-300 px-5 py-2.5 font-medium text-slate-700 hover:bg-slate-100">
          Log in
        </Link>
      </div>
    </div>
  );
}
