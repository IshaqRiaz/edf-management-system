import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  Phone,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Sun,
  Moon,
  Sparkles,
  Loader2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

export const LoginModal: React.FC = () => {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [selectedQuickRole, setSelectedQuickRole] = useState<'admin' | 'visitor' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleQuickPopulate = (role: 'admin' | 'visitor') => {
    setSelectedQuickRole(role);
    setError(null);
    if (role === 'admin') {
      setPhone('03001234567');
      setPassword('admin123');
    } else {
      setPhone('03009876543');
      setPassword('visitor123');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!phone.trim() || !password) {
      setError('Please enter both your username (phone number) and password.');
      return;
    }

    setError(null);
    setIsLoading(true);

    const result = await login(phone.trim(), password);
    setIsLoading(false);

    if (!result.success) {
      setError(result.error || 'Invalid phone number or password.');
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col items-center justify-center px-4 py-8 sm:p-6 bg-slate-100/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Top-right theme switch */}
      <div className="fixed top-4 right-4 z-20">
        <button
          type="button"
          onClick={toggleTheme}
          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 shadow-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" />
          )}
        </button>
      </div>

      <div className="w-full max-w-md min-w-0">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-slate-900/5 dark:shadow-black/40 overflow-hidden">
          {/* Top gradient accent bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-400" />

          <div className="px-6 pt-8 pb-7 sm:px-8 sm:pt-9 sm:pb-8">
            {/* Brand Header */}
            <div className="text-center mb-7">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-600/30 mb-5">
                <Sparkles className="w-8 h-8" />
              </div>
              <h1 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight text-balance">
                EDF Management System
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2">
                Employee Demand Form Coordinator Portal
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 text-red-700 dark:text-red-300 text-xs sm:text-sm font-medium flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-phone"
                  className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Username (Phone Number)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    id="login-phone"
                    name="phone"
                    type="text"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (selectedQuickRole) setSelectedQuickRole(null);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. 03001234567"
                    autoComplete="username"
                    required
                    className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (selectedQuickRole) setSelectedQuickRole(null);
                      if (error) setError(null);
                    }}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 px-3.5 flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer focus-visible:outline-none"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[48px] mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm sm:text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </form>

            {/* Quick Role Login Section */}
            <div className="mt-7 pt-6 border-t border-slate-100 dark:border-slate-800">
              <p className="text-center text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 mb-3.5">
                Quick Role Login (Click to populate)
              </p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleQuickPopulate('admin')}
                  className={`min-w-0 text-left p-3.5 rounded-2xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    selectedQuickRole === 'admin'
                      ? 'border-blue-400 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-blue-500/15'
                      : 'border-blue-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/30 dark:hover:bg-blue-950/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold text-xs sm:text-sm mb-1">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Admin</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                    Coordinator (Full Access)
                  </p>
                  <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 mt-2 leading-relaxed break-words">
                    03001234567 / admin123
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickPopulate('visitor')}
                  className={`min-w-0 text-left p-3.5 rounded-2xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    selectedQuickRole === 'visitor'
                      ? 'border-blue-400 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-blue-500/15'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm mb-1">
                    <UserCheck className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-400" />
                    <span>Visitor</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                    Search &amp; View Only
                  </p>
                  <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 mt-2 leading-relaxed break-words">
                    03009876543 / visitor123
                  </p>
                </button>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-5 px-4 leading-relaxed">
          Single Office Coordinator System &bull; Relational Cloud SQL Database
        </p>
      </div>
    </div>
  );
};
