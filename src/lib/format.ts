export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDate(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  const d = isoOrDate.length === 10 ? new Date(`${isoOrDate}T00:00:00`) : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function getInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'BM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatRoleLabel(role: string): string {
  return role === 'ADMIN' ? 'Administrator' : 'Employee';
}

export function formatStatusLabel(status: string): string {
  switch (status) {
    case 'PRESENT':
      return 'On time';
    case 'LATE':
      return 'Late';
    case 'EARLY_DEPARTURE':
      return 'Early out';
    case 'COMPLETED':
      return 'Completed';
    case 'CORRECTED':
      return 'Corrected';
    case 'ACTIVE':
      return 'Active';
    case 'PROBATION':
      return 'Probation';
    case 'ON_LEAVE':
      return 'On leave';
    case 'INACTIVE':
      return 'Inactive';
    case 'CHECK_IN':
      return 'Check-in';
    case 'CHECK_OUT':
      return 'Check-out';
    case 'REJECTED':
      return 'Rejected';
    default:
      return status;
  }
}

export function getStatusTextClass(status: string): string {
  switch (status) {
    case 'PRESENT':
    case 'ACTIVE':
    case 'CHECK_IN':
    case 'SUCCESS':
      return 'text-[#0F6B4E]';
    case 'LATE':
    case 'EARLY_DEPARTURE':
    case 'PROBATION':
    case 'ON_LEAVE':
      return 'text-[#B45309]';
    case 'REJECTED':
    case 'INACTIVE':
    case 'FAILURE':
      return 'text-[#B91C1C]';
    case 'COMPLETED':
    case 'CHECK_OUT':
    case 'CORRECTED':
      return 'text-[#1E3A5F]';
    default:
      return 'text-[#5B6470]';
  }
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function haversinePreviewMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
