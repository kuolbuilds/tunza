import { useState } from 'react';
import { VisitorPoint } from '../../types/tunza';

interface VisitorChartProps {
  series7d: VisitorPoint[];
  series30d: VisitorPoint[];
}

export function VisitorChart({
  series7d,
  series30d,
}: VisitorChartProps) {
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const data = range === '7d' ? series7d : series30d;
  const maxVisitors = Math.max(...data.map((d) => d.visitors), 1);
  const totalVisitors = data.reduce((acc, d) => acc + d.visitors, 0);
  const totalViews = data.reduce((acc, d) => acc + d.views, 0);

  return (
    <section className="apple-card border border-[#E5E5E5] dark:border-[#262626] rounded-2xl bg-white dark:bg-[#141416] p-6 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#FAFAFA]">
            Store traffic
          </h2>
          <p className="text-sm text-[#666666] dark:text-[#A3A3A3] tabular-nums">
            {totalVisitors === 0 && totalViews === 0
              ? 'Visitor and product view activity will appear here as shoppers browse your store.'
              : `${totalVisitors.toLocaleString('en-US')} visitors · ${totalViews.toLocaleString('en-US')} product views`}
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-[#F5F5F7] dark:bg-[#1C1C1E] rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setRange('7d');
              setActiveIndex(null);
            }}
            className={`min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              range === '7d'
                ? 'bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                : 'text-[#666666] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
            }`}
          >
            7 days
          </button>
          <button
            type="button"
            onClick={() => {
              setRange('30d');
              setActiveIndex(null);
            }}
            className={`min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              range === '30d'
                ? 'bg-white dark:bg-[#141416] text-[#111111] dark:text-[#FAFAFA] shadow-xs'
                : 'text-[#666666] dark:text-[#A3A3A3] hover:text-[#111111] dark:hover:text-[#FAFAFA]'
            }`}
          >
            30 days
          </button>
        </div>
      </div>

      <div className="relative h-52 sm:h-64 flex items-end gap-3 sm:gap-6 pt-8 border-b border-[#E5E5E5] dark:border-[#262626] pb-4">
        {data.map((point, idx) => {
          const isZero = point.visitors === 0;
          const heightStyle = isZero
            ? '6px'
            : `${Math.max(10, Math.round((point.visitors / maxVisitors) * 100))}%`;
          const isActive = activeIndex === idx;

          return (
            <button
              key={point.label}
              type="button"
              onClick={() => setActiveIndex(isActive ? null : idx)}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              aria-label={`${point.label}: ${point.visitors} visitors, ${point.views} product views`}
              className="flex-1 h-full flex flex-col justify-end items-center group relative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] dark:focus-visible:outline-[#FAFAFA] rounded-lg"
            >
              {isActive && (
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 bg-[#111111] dark:bg-[#FAFAFA] text-white dark:text-[#111111] text-xs font-mono tabular-nums rounded-lg whitespace-nowrap pointer-events-none shadow-sm">
                  {point.visitors.toLocaleString('en-US')} visitors ·{' '}
                  {point.views.toLocaleString('en-US')} views
                </div>
              )}
              <div className="w-full max-w-[52px] h-full flex items-end">
                <div
                  style={{ height: heightStyle }}
                  className={`w-full rounded-t-lg transition-all duration-150 ${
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

      <div className="flex items-center gap-3 sm:gap-6 pt-3.5">
        {data.map((point) => (
          <div
            key={point.label}
            className="flex-1 text-center text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] tabular-nums truncate"
          >
            {point.label}
          </div>
        ))}
      </div>
    </section>
  );
}
