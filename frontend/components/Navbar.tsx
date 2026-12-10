'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await logout();
    router.push('/login');
  }

  const linkClass = (href: string) =>
    `px-3 py-2 rounded-md text-sm font-medium ${
      pathname === href ? 'bg-brand-500 text-white' : 'text-slate-600 hover:bg-slate-100'
    }`;

  return (
    <nav className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-semibold text-brand-700">
          ViralLens
        </Link>
        {user && (
          <div className="flex items-center gap-2">
            <Link href="/dashboard" className={linkClass('/dashboard')}>
              Documents
            </Link>
            <Link href="/chat" className={linkClass('/chat')}>
              Chat
            </Link>
            <span className="mx-2 hidden text-sm text-slate-400 sm:inline">{user.email}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Log out
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
