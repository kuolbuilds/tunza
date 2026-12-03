import { useState } from 'react';
import { VisitorPoint } from '../../types/tunza';

interface VisitorChartProps {
  series7d: VisitorPoint[];
  series30d: VisitorPoint[];
  canView30d?: boolean;
  onUpgrade?: () => void;
}

export function VisitorChart({
  series7d,
  series30d,
  canView30d = true,
  onUpgrade,
}: VisitorChartProps) {
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [lockedNotice, setLockedNotice] = useState(false);

  const effectiveRange = range === '30d' && canView30d ? '30d' : '7d';
  const data = effectiveRange === '7d' ? series7d : series30d;
  const maxVisitors = Math.max(...data.map((d) => d.visitors), 1);
  const totalVisitors = data.reduce((acc, d) => acc + d.visitors, 0);
  const totalViews = data.reduce((acc, d) => acc + d.views, 0);

  return (
    <div className="apple-card border border-[#E5E5E5]/80 dark:border-[#262626] rounded-2xl bg-white dark:bg-[#141416] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[#111111] dark:text-[#FAFAFA]">
            Store visitors
          </h3>
          <p className="text-xs text-[#737373] dark:text-[#A3A3A3] mt-1 tabular-nums">
            {totalVisitors === 0 && totalViews === 0
              ? 'No visits recorded yet'
              : `${totalVisitors.toLocaleString('en-US')} visits · ${totalViews.toLocaleString('en-US')} product views`}
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl">
          <button
            type="button"
            onClick={() => {
              setRange('7d');
              setLockedNotice(false);
              setActiveIndex(null);
            }}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
              effectiveRange === '7d'
                ? 'bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
            }`}
          >
            7 days
          </button>
          <button
            type="button"
            onClick={() => {
              if (!canView30d) {
                setLockedNotice(true);
                return;
              }
              setRange('30d');
              setLockedNotice(false);
              setActiveIndex(null);
            }}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
              effectiveRange === '30d'
                ? 'bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                : 'text-[#737373] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
            }`}
          >
            30 days {!canView30d ? '· Starter+' : ''}
          </button>
        </div>
      </div>

      {lockedNotice && !canView30d && (
        <div className="mb-5 px-4 py-3 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-[#737373] dark:text-[#A3A3A3]">
            30-day & 90-day visitor history unlocks on Starter and higher plans.
          </span>
          {onUpgrade && (
            <button
              type="button"
              onClick={onUpgrade}
              className="px-3.5 py-1.5 font-medium bg-[#111111] text-white dark:bg-[#FAFAFA] dark:text-[#111111] rounded-full hover:opacity-85"
            >
              View plans
            </button>
          )}
        </div>
      )}

      <div className="relative h-44 sm:h-48 flex items-end gap-2 sm:gap-5 pt-7 border-b border-[#E5E5E5]/80 dark:border-[#262626] pb-3">
        {data.map((point, idx) => {
          const isZero = point.visitors === 0;
          const heightStyle = isZero
            ? '4px'
            : `${Math.max(8, Math.round((point.visitors / maxVisitors) * 100))}%`;
          const isActive = activeIndex === idx;

          return (
            <button
              key={point.label}
              type="button"
              onClick={() => setActiveIndex(isActive ? null : idx)}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              aria-label={`${point.label}: ${point.visitors} visits, ${point.views} views`}
              className="flex-1 h-full flex flex-col justify-end items-center group relative focus:outline-none"
            >
              {isActive && (
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10 px-2.5 py-1 bg-[#111111] dark:bg-[#FAFAFA] text-white dark:text-[#111111] text-[11px] font-mono tabular-nums rounded-lg whitespace-nowrap pointer-events-none shadow-sm">
                  {point.visitors.toLocaleString('en-US')} ·{' '}
                  {point.views.toLocaleString('en-US')}v
                </div>
              )}
              <div className="w-full max-w-[44px] h-full flex items-end">
                <div
                  style={{ height: heightStyle }}
                  className={`w-full rounded-t-md transition-all duration-150 ${
                    isZero
                      ? 'bg-[#E5E5E5] dark:bg-[#262626]'
                      : isActive
                        ? 'bg-[#111111] dark:bg-[#FAFAFA]'
                        : 'bg-[#111111]/85 dark:bg-[#FAFAFA]/85'
                  }`}
                />
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 sm:gap-5 pt-3">
        {data.map((point) => (
          <div
            key={point.label}
            className="flex-1 text-center text-[11px] sm:text-xs text-[#737373] dark:text-[#A3A3A3] tabular-nums truncate"
          >
            {point.label}
          </div>
        ))}
      </div>
    </div>
  );
}
