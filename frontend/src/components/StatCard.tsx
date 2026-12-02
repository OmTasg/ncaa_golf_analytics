import React from 'react';

interface StatCardProps {
  label: string;
  value: string;
  subvalue?: string;
  accent?: 'gold' | 'emerald' | 'sky' | 'rose' | 'neutral';
  icon?: React.ReactNode;
}

const accentBorders: Record<NonNullable<StatCardProps['accent']>, string> = {
  gold: 'border-[#B3A369]/40 bg-gradient-to-br from-[#0D1626] via-[#0D1626] to-[#B3A369]/10',
  emerald: 'border-emerald-500/30 bg-gradient-to-br from-[#0D1626] via-[#0D1626] to-emerald-500/10',
  sky: 'border-sky-500/30 bg-gradient-to-br from-[#0D1626] via-[#0D1626] to-sky-500/10',
  rose: 'border-rose-500/30 bg-gradient-to-br from-[#0D1626] via-[#0D1626] to-rose-500/10',
  neutral: 'border-slate-800 bg-[#0D1626]',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subvalue,
  accent = 'neutral',
  icon,
}) => {
  return (
    <div
      className={`rounded-xl border p-4 shadow-lg shadow-black/20 transition-colors hover:border-[#B3A369]/50 ${accentBorders[accent]}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        {icon && <span className="text-[#B3A369]">{icon}</span>}
      </div>
      <div className="mt-2 font-mono-num text-2xl font-bold tracking-tight text-white">
        {value}
      </div>
      {subvalue && (
        <div className="mt-1 text-xs text-slate-400 leading-relaxed">{subvalue}</div>
      )}
    </div>
  );
};
