export function formatSigned(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const fixed = val.toFixed(digits);
  if (val > 0) return `+${fixed}`;
  return fixed;
}

export function formatToPar(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const rounded = Math.round(val);
  if (rounded === 0) return 'E';
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

export function toParColor(val: number | null | undefined): string {
  if (val === null || val === undefined) return 'text-slate-400';
  if (val < 0) return 'text-emerald-400';
  if (val === 0) return 'text-slate-200';
  return 'text-rose-400';
}

export function profileBadgeClass(profile: string): string {
  switch (profile) {
    case 'Steady Anchor':
      return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
    case 'Balanced':
      return 'bg-sky-500/15 text-sky-300 border border-sky-500/30';
    case 'High-Upside':
      return 'bg-amber-500/15 text-amber-300 border border-amber-500/30';
    default:
      return 'bg-slate-700/40 text-slate-300 border border-slate-600/40';
  }
}

export function playerBucketId(playerId: string): number {
  let sum = 0;
  for (let i = 0; i < playerId.length; i++) {
    sum += playerId.charCodeAt(i);
  }
  return sum % 16;
}
