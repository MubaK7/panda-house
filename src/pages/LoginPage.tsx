import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Lock, User } from 'lucide-react';
import { PandaLogo } from '../components/PandaLogo';
import { apiRequest } from '../lib/api';
import type { AuthUser } from '../types';

export const LoginPage: React.FC<{ onLoggedIn?: (user: AuthUser) => void }> = ({ onLoggedIn }) => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onLoggedIn?.(res.user);
      navigate(res.user.role === 'manager' ? '/admin' : '/staff', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF7F2] px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-[#E7E0D5] bg-white p-7 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <PandaLogo size={42} />
            <div>
              <h1 className="font-display text-xl font-bold text-[#171717]">Panda House</h1>
              <p className="text-xs font-medium text-stone-500">Staff &amp; Manager Portal</p>
            </div>
          </div>
          <Link
            to="/"
            className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#E7E0D5] px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-[#171717]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="mb-1.5 block text-sm font-bold text-[#171717]">
              Username or Phone
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. staff1 or manager"
                className="min-h-[46px] w-full rounded-2xl border border-[#E7E0D5] bg-[#FAF7F2] pr-4 pl-10 text-base text-[#171717] focus:border-[#C83E1B] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-bold text-[#171717]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-[46px] w-full rounded-2xl border border-[#E7E0D5] bg-[#FAF7F2] pr-4 pl-10 text-base text-[#171717] focus:border-[#C83E1B] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C83E1B] px-6 py-3 font-bold text-white shadow-sm transition hover:bg-[#A53013] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-5 w-5 animate-spin" />}
            <span>{loading ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF7F2] p-4 text-xs text-stone-600">
          <p className="font-bold text-[#171717]">Demo Seeded Accounts (change in Manager Console):</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setUsername('staff1');
                setPassword('panda-staff');
              }}
              className="rounded-xl border border-[#E7E0D5] bg-white px-3 py-2 text-left hover:border-[#C83E1B]"
            >
              <strong className="block text-[#171717]">Staff</strong>
              <span className="font-mono">staff1 / panda-staff</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('manager');
                setPassword('panda-manager');
              }}
              className="rounded-xl border border-[#E7E0D5] bg-white px-3 py-2 text-left hover:border-[#C83E1B]"
            >
              <strong className="block text-[#171717]">Manager</strong>
              <span className="font-mono">manager / panda-manager</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
