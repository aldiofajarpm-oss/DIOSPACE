import crypto from 'node:crypto';

let devEphemeralSecret: string | null = null;
let warnedMissingDevSecret = false;

export function isQrSecretConfigured(): boolean {
  const configured = process.env['QR_SIGNING_SECRET'];
  return typeof configured === 'string' && configured.trim().length >= 32;
}

export function getQrSigningSecret(): string {
  const configured = process.env['QR_SIGNING_SECRET']?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }

  if (configured && configured.length > 0 && configured.length < 32) {
    throw new Error('QR_SIGNING_SECRET must be at least 32 characters long.');
  }

  if (process.env['NODE_ENV'] === 'production') {
    throw new Error(
      'QR_SIGNING_SECRET is required in production. Refusing to fall back to an ephemeral development secret.',
    );
  }

  if (!devEphemeralSecret) {
    devEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  if (!warnedMissingDevSecret) {
    warnedMissingDevSecret = true;
    console.warn(
      '[BONMANCHE] QR_SIGNING_SECRET is not set; using an ephemeral development secret. Configure a 32+ character secret in production.',
    );
  }
  return devEphemeralSecret;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateSignedQrPayload(expiresAtMs: number): {
  qrPayload: string;
  tokenRef: string;
  tokenHash: string;
} {
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    throw new Error('Invalid expiration timestamp.');
  }
  const nonce = crypto.randomBytes(24).toString('base64url');
  const tokenRef = crypto.randomBytes(8).toString('hex');
  const body = `bm1.${nonce}.${Math.trunc(expiresAtMs)}`;
  const signature = crypto
    .createHmac('sha256', getQrSigningSecret())
    .update(body)
    .digest('base64url');
  const qrPayload = `${body}.${signature}`;
  const tokenHash = sha256Hex(qrPayload);
  return { qrPayload, tokenRef, tokenHash };
}

export function verifySignedQrFormat(qrPayload: string): {
  validFormat: boolean;
  expiresAtMs: number | null;
  signatureValid: boolean;
} {
  const trimmed = qrPayload.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4 || parts[0] !== 'bm1') {
    return { validFormat: false, expiresAtMs: null, signatureValid: false };
  }
  const [, nonce, expStr, providedSig] = parts;
  if (!nonce || !expStr || !providedSig) {
    return { validFormat: false, expiresAtMs: null, signatureValid: false };
  }
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(nonce)) {
    return { validFormat: false, expiresAtMs: null, signatureValid: false };
  }
  if (!/^\d{10,16}$/.test(expStr)) {
    return { validFormat: false, expiresAtMs: null, signatureValid: false };
  }
  const expiresAtMs = Number(expStr);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    return { validFormat: false, expiresAtMs: null, signatureValid: false };
  }

  const body = `bm1.${nonce}.${expStr}`;
  const expectedSig = crypto
    .createHmac('sha256', getQrSigningSecret())
    .update(body)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  const signatureValid = a.length === b.length && crypto.timingSafeEqual(a, b);
  return { validFormat: true, expiresAtMs, signatureValid };
}

export type GpsValidationResult =
  | { state: 'MISSING' }
  | { state: 'INVALID'; message: string }
  | { state: 'VALID'; latitude: number; longitude: number };

export function validateGpsCoordinates(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): GpsValidationResult {
  const hasLat = latitude !== null && latitude !== undefined;
  const hasLng = longitude !== null && longitude !== undefined;
  if (!hasLat && !hasLng) return { state: 'MISSING' };
  if (hasLat !== hasLng) {
    return { state: 'INVALID', message: 'Both latitude and longitude must be provided together.' };
  }
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return { state: 'INVALID', message: 'GPS coordinates must be finite numbers.' };
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return { state: 'INVALID', message: 'GPS coordinates are out of valid Earth bounds.' };
  }
  if (Math.abs(latitude) < 0.0001 && Math.abs(longitude) < 0.0001) {
    return { state: 'INVALID', message: 'Null Island (0, 0) coordinates are rejected.' };
  }
  return { state: 'VALID', latitude, longitude };
}

export function haversineDistanceMeters(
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
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function getLocalDateAndMinutes(
  date: Date,
  timezone: string,
): { workDate: string; minutesOfDay: number } {
  let safeTz = timezone || 'Asia/Jakarta';
  try {
    Intl.DateTimeFormat('en-CA', { timeZone: safeTz }).format(date);
  } catch {
    safeTz = 'Asia/Jakarta';
  }

  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const workDate = dateFmt.format(date);
  const parts = timeFmt.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return { workDate, minutesOfDay: hour * 60 + minute };
}

export function parseHhMmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function computeLateMinutes(
  nowMinutes: number,
  shiftStart: string,
  graceMinutes: number,
): number {
  const start = parseHhMmToMinutes(shiftStart);
  const diff = nowMinutes - start;
  if (diff <= graceMinutes) return 0;
  return diff;
}

export function computeEarlyDepartureMinutes(
  nowMinutes: number,
  shiftEnd: string,
  thresholdMinutes: number,
  isOvernight: boolean,
): number {
  const end = parseHhMmToMinutes(shiftEnd);
  let actual = nowMinutes;
  if (isOvernight && actual < end - 360) {
    actual += 1440;
  }
  const diff = end - actual;
  if (diff <= thresholdMinutes) return 0;
  return diff;
}
