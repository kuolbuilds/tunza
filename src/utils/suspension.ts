export interface SuspensionPreset {
  label: string;
  hours: number; // 0 = indefinite
}

export const SUSPENSION_PRESETS: SuspensionPreset[] = [
  { label: '1 hour', hours: 1 },
  { label: '3 hours', hours: 3 },
  { label: '6 hours', hours: 6 },
  { label: '12 hours', hours: 12 },
  { label: '24 hours', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '7 days', hours: 168 },
  { label: '30 days', hours: 720 },
  { label: 'Indefinite', hours: 0 },
];

export function formatDurationFromHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return 'Indefinite';
  const rounded = Math.round(hours);
  if (rounded < 24) {
    return `${rounded} ${rounded === 1 ? 'hour' : 'hours'}`;
  }
  if (rounded % 24 === 0) {
    const days = rounded / 24;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  const days = Math.floor(rounded / 24);
  const remHours = rounded % 24;
  return `${days}d ${remHours}h`;
}

export function isEffectivelySuspended(
  status: string | undefined,
  suspendedUntilMs?: number,
  nowMs = Date.now()
): boolean {
  if (status !== 'Suspended') return false;
  if (suspendedUntilMs && suspendedUntilMs > 0 && nowMs >= suspendedUntilMs) {
    return false;
  }
  return true;
}

export function formatRemainingSuspensionTime(
  suspendedUntilMs?: number,
  nowMs = Date.now()
): string {
  if (!suspendedUntilMs || suspendedUntilMs <= 0) {
    return 'Until restored by an administrator';
  }
  const diffMs = Math.max(0, suspendedUntilMs - nowMs);
  if (diffMs === 0) {
    return 'Suspension period ending now';
  }

  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return `${totalMinutes} ${totalMinutes === 1 ? 'minute' : 'minutes'} remaining`;
  }

  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    if (remMinutes === 0) {
      return `${totalHours} ${totalHours === 1 ? 'hour' : 'hours'} remaining`;
    }
    return `${totalHours}h ${remMinutes}m remaining`;
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  if (remHours === 0) {
    return `${days} ${days === 1 ? 'day' : 'days'} remaining`;
  }
  return `${days} ${days === 1 ? 'day' : 'days'} ${remHours}h remaining`;
}

export function formatSuspensionEndTimestamp(suspendedUntilMs?: number): string {
  if (!suspendedUntilMs || suspendedUntilMs <= 0) return '';
  try {
    return new Date(suspendedUntilMs).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
