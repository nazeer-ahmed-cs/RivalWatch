import { RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';

export type NavTab = 'dashboard' | 'timeline' | 'setup';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onCheckNow: () => void;
  isChecking: boolean;
  canCheckNow: boolean;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  checkProgress: { completed: number; total: number };
  elapsedSeconds: number;
}

export function Header({
  activeTab,
  onSelectTab,
  onCheckNow,
  isChecking,
  canCheckNow,
  autoRefresh,
  onToggleAutoRefresh,
  checkProgress,
  elapsedSeconds,
}: HeaderProps) {
  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'timeline', label: 'Changes' },
    { id: 'setup', label: 'Setup' },
  ];

  const activePosition =
    checkProgress.total > 0
      ? Math.min(checkProgress.completed + 1, checkProgress.total)
      : 0;
  const checkLabel = isChecking
    ? checkProgress.total > 1
      ? `Checking ${activePosition} of ${checkProgress.total} · ${elapsedSeconds}s`
      : `Checking… ${elapsedSeconds}s`
    : 'Check now';
  const checkShortLabel = isChecking ? 'Checking' : 'Check now';

  return (
    <header className="sticky top-0 z-30 glass border-b border-stone-200/80">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-white md:hidden" />
      <div className="relative h-[3px] w-full animate-gradient bg-[linear-gradient(90deg,#881337,#c6a15b,#9f1239,#881337)]" />

      {/* Mobile layout (under 768px) */}
      <div className="relative px-4 pb-3 pt-2 md:hidden">
        <div className="flex h-12 items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="group flex min-w-0 shrink-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337]"
          >
            <img
              src="/brand/icon-192.png"
              alt="RivalWatch logo"
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-glow"
            />
            <span className="truncate font-display text-xl font-bold leading-none tracking-tight text-stone-900">
              Rival<span className="text-gradient">Watch</span>
            </span>
          </button>

          <motion.button
            type="button"
            onClick={onCheckNow}
            disabled={isChecking || !canCheckNow}
            title={checkLabel}
            aria-label={checkLabel}
            whileTap={isChecking || !canCheckNow ? undefined : { scale: 0.97 }}
            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-br from-[#881337] to-[#6d0e2b] px-3 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(136,19,55,0.8)] transition-opacity disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#881337] ${
              isChecking ? 'animate-pulse-ring' : ''
            }`}
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${isChecking ? 'animate-spin' : ''}`} />
            <span className="hidden min-[380px]:inline">{checkShortLabel}</span>
          </motion.button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="mt-2 grid w-full grid-cols-3 gap-1 rounded-xl border border-stone-200 bg-white/70 p-1"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex w-full items-center justify-center rounded-lg px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337] ${
                  isActive ? 'text-white' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-pill-mobile"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-br from-[#881337] to-[#6d0e2b] shadow-[0_6px_16px_-6px_rgba(136,19,55,0.7)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white/70 px-3">
          <span className="flex items-center gap-2 text-xs font-semibold text-stone-600">
            <span className="relative flex h-2 w-2">
              {autoRefresh && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  autoRefresh ? 'bg-emerald-500' : 'bg-stone-400'
                }`}
              />
            </span>
            Auto refresh
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={autoRefresh}
            aria-label="Automatically refresh the dashboard every 45 seconds"
            onClick={onToggleAutoRefresh}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337] ${
              autoRefresh ? 'bg-emerald-500' : 'bg-stone-300'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                autoRefresh ? 'translate-x-4.5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Desktop layout (768px and above) */}
      <div className="relative mx-auto hidden h-16 max-w-6xl items-center justify-between gap-4 px-6 md:flex">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="group flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337]"
        >
          <motion.img
            whileHover={{ rotate: -6, scale: 1.06 }}
            transition={{ type: 'spring', stiffness: 320, damping: 16 }}
            src="/brand/icon-192.png"
            alt="RivalWatch logo"
            className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-glow"
          />
          <span className="font-display text-[1.45rem] font-bold leading-none tracking-tight text-stone-900 whitespace-nowrap">
            Rival<span className="text-gradient">Watch</span>
          </span>
        </button>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1 rounded-full border border-stone-200/80 bg-white/60 p-1"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#881337] ${
                  isActive ? 'text-white' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-br from-[#881337] to-[#6d0e2b] shadow-[0_6px_16px_-6px_rgba(136,19,55,0.7)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            aria-pressed={autoRefresh}
            title="Automatically refresh the dashboard every 45 seconds"
            className={`group inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              autoRefresh
                ? 'border-emerald-300/70 bg-emerald-50 text-emerald-800'
                : 'border-stone-200 bg-white/70 text-stone-600 hover:text-stone-900'
            }`}
          >
            <span className="relative flex h-2 w-2">
              {autoRefresh && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  autoRefresh ? 'bg-emerald-500' : 'bg-stone-400'
                }`}
              />
            </span>
            <span>Auto</span>
          </button>

          <motion.button
            type="button"
            onClick={onCheckNow}
            disabled={isChecking || !canCheckNow}
            title={isChecking ? checkLabel : 'Check all competitors now'}
            aria-live="polite"
            whileHover={isChecking || !canCheckNow ? undefined : { scale: 1.03 }}
            whileTap={isChecking || !canCheckNow ? undefined : { scale: 0.97 }}
            className={`relative inline-flex items-center gap-2 overflow-hidden rounded-lg bg-gradient-to-br from-[#881337] to-[#6d0e2b] px-4 py-2 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(136,19,55,0.8)] transition-opacity disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#881337] cursor-pointer ${
              isChecking ? 'animate-pulse-ring' : ''
            }`}
          >
            <span className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(110deg,transparent,rgba(255,255,255,0.4),transparent)] group-hover:translate-x-full" />
            <RefreshCw className={`h-4 w-4 shrink-0 ${isChecking ? 'animate-spin' : ''}`} />
            <span className="tabular-nums">{checkLabel}</span>
          </motion.button>
        </div>
      </div>
    </header>
  );
}
