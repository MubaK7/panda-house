import React, { useState } from 'react';
import { motion } from 'framer-motion';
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
    <div className="dark-grid-bg flex min-h-dvh flex-col items-center justify-center bg-[#0f0f12] px-4 py-10 text-[#f5f5f7]">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="luxury-card w-full max-w-md space-y-6 rounded-[24px] p-7"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <PandaLogo size={42} />
            <div>
              <h1 className="font-display text-xl font-bold text-white">Panda House</h1>
              <p className="text-xs font-medium text-zinc-400">Staff &amp; Manager Portal</p>
            </div>
          </div>
          <Link
            to="/"
            className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-white/12 bg-[#1c1c23] px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-[#E5A024]/60 hover:text-[#E5A024]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Home</span>
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="mb-1.5 block text-sm font-bold text-white">
              Username or Phone
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. staff1 or manager"
                className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-[#1c1c23] pr-4 pl-10 text-base text-white placeholder:text-zinc-500 focus:border-[#E5A024] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-bold text-white">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-[46px] w-full rounded-2xl border border-white/10 bg-[#1c1c23] pr-4 pl-10 text-base text-white placeholder:text-zinc-500 focus:border-[#E5A024] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E5A024] px-6 py-3 font-bold text-[#0f0f12] shadow-lg transition hover:bg-[#F2B43B] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-5 w-5 animate-spin" />}
            <span>{loading ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        <div className="rounded-2xl border border-white/10 bg-[#1c1c23] p-4 text-xs text-zinc-400">
          <p className="font-bold text-zinc-200">Demo Seeded Accounts (change in Manager Console):</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setUsername('staff1');
                setPassword('panda-staff');
              }}
              className="rounded-xl border border-white/10 bg-[#15151a] px-3 py-2 text-left transition hover:border-[#E5A024]/60"
            >
              <strong className="block text-white">Staff</strong>
              <span className="font-mono text-[#F5C55B]">staff1 / panda-staff</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('manager');
                setPassword('panda-manager');
              }}
              className="rounded-xl border border-white/10 bg-[#15151a] px-3 py-2 text-left transition hover:border-[#E5A024]/60"
            >
              <strong className="block text-white">Manager</strong>
              <span className="font-mono text-[#F5C55B]">manager / panda-manager</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
