import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEarlyDepartureMinutes,
  computeLateMinutes,
  generateSignedQrPayload,
  getLocalDateAndMinutes,
  getQrSigningSecret,
  haversineDistanceMeters,
  isQrSecretConfigured,
  sha256Hex,
  validateGpsCoordinates,
  verifySignedQrFormat,
} from '../src/lib/attendance-utils.ts';
import { sanitizeCsvCell } from '../src/middleware/auth.ts';

test('QR payload contains no PII/credentials and passes HMAC verification', () => {
  const prevSecret = process.env['QR_SIGNING_SECRET'];
  process.env['QR_SIGNING_SECRET'] = 'a'.repeat(40);
  try {
    const exp = Date.now() + 30_000;
    const { qrPayload, tokenRef, tokenHash } = generateSignedQrPayload(exp);
    assert.ok(qrPayload.startsWith('bm1.'));
    assert.equal(tokenRef.length, 16);
    assert.equal(tokenHash, sha256Hex(qrPayload));
    assert.ok(!qrPayload.includes('@'));
    assert.ok(!qrPayload.includes('BM-'));

    const verified = verifySignedQrFormat(qrPayload);
    assert.equal(verified.validFormat, true);
    assert.equal(verified.signatureValid, true);
    assert.equal(verified.expiresAtMs, Math.trunc(exp));
  } finally {
    if (prevSecret === undefined) delete process.env['QR_SIGNING_SECRET'];
    else process.env['QR_SIGNING_SECRET'] = prevSecret;
  }
});

test('QR verification rejects tampered payload, invalid signature, and malformed tokens', () => {
  const prevSecret = process.env['QR_SIGNING_SECRET'];
  process.env['QR_SIGNING_SECRET'] = 'b'.repeat(40);
  try {
    const exp = Date.now() + 30_000;
    const { qrPayload } = generateSignedQrPayload(exp);
    const parts = qrPayload.split('.');

    // Modified expiration timestamp
    const tamperedExp = `${parts[0]}.${parts[1]}.${exp + 60_000}.${parts[3]}`;
    const tamperedExpRes = verifySignedQrFormat(tamperedExp);
    assert.equal(tamperedExpRes.validFormat, true);
    assert.equal(tamperedExpRes.signatureValid, false);

    // Modified signature byte
    const badSig = `${parts[3]!.slice(0, -1)}${parts[3]!.endsWith('A') ? 'B' : 'A'}`;
    const badSigRes = verifySignedQrFormat(`${parts[0]}.${parts[1]}.${parts[2]}.${badSig}`);
    assert.equal(badSigRes.signatureValid, false);

    // Malformed strings
    assert.equal(verifySignedQrFormat('not-a-token').validFormat, false);
    assert.equal(verifySignedQrFormat('bm1.short.1234.sig').validFormat, false);
    assert.equal(verifySignedQrFormat('').validFormat, false);

    // Secret rotation invalidates old tokens
    process.env['QR_SIGNING_SECRET'] = 'c'.repeat(40);
    assert.equal(verifySignedQrFormat(qrPayload).signatureValid, false);
  } finally {
    if (prevSecret === undefined) delete process.env['QR_SIGNING_SECRET'];
    else process.env['QR_SIGNING_SECRET'] = prevSecret;
  }
});

test('Production refuses missing or weak QR_SIGNING_SECRET', () => {
  const prevEnv = process.env['NODE_ENV'];
  const prevSecret = process.env['QR_SIGNING_SECRET'];
  try {
    process.env['NODE_ENV'] = 'production';
    delete process.env['QR_SIGNING_SECRET'];
    assert.equal(isQrSecretConfigured(), false);
    assert.throws(() => getQrSigningSecret(), /required in production/);

    process.env['QR_SIGNING_SECRET'] = 'too-short';
    assert.equal(isQrSecretConfigured(), false);
    assert.throws(() => getQrSigningSecret(), /at least 32 characters/);

    process.env['QR_SIGNING_SECRET'] = 'z'.repeat(32);
    assert.equal(isQrSecretConfigured(), true);
    assert.equal(getQrSigningSecret().length, 32);
  } finally {
    if (prevEnv === undefined) delete process.env['NODE_ENV'];
    else process.env['NODE_ENV'] = prevEnv;
    if (prevSecret === undefined) delete process.env['QR_SIGNING_SECRET'];
    else process.env['QR_SIGNING_SECRET'] = prevSecret;
  }
});

test('GPS validation handles missing, partial, out-of-range, and Null Island coordinates', () => {
  assert.deepEqual(validateGpsCoordinates(null, null), { state: 'MISSING' });
  assert.deepEqual(validateGpsCoordinates(undefined, undefined), { state: 'MISSING' });
  assert.equal(validateGpsCoordinates(-6.23, null).state, 'INVALID');
  assert.equal(validateGpsCoordinates(null, 106.8).state, 'INVALID');
  assert.equal(validateGpsCoordinates(95, 106.8).state, 'INVALID');
  assert.equal(validateGpsCoordinates(-6.23, 190).state, 'INVALID');
  assert.equal(validateGpsCoordinates(0, 0).state, 'INVALID');
  assert.equal(validateGpsCoordinates(Number.NaN, 106.8).state, 'INVALID');
  assert.deepEqual(validateGpsCoordinates(-6.2301, 106.8095), {
    state: 'VALID',
    latitude: -6.2301,
    longitude: 106.8095,
  });
});

test('Haversine distance accurately checks geofence boundaries', () => {
  // Exact same point
  assert.equal(haversineDistanceMeters(-6.2301, 106.8095, -6.2301, 106.8095), 0);
  // ~111m north (0.001 degree latitude)
  const north111 = haversineDistanceMeters(-6.2301, 106.8095, -6.2291, 106.8095);
  assert.ok(north111 >= 109 && north111 <= 113, `Expected ~111m, got ${north111}m`);
  // Senopati to Kemang (~3.5 km)
  const crossBranch = haversineDistanceMeters(-6.2301, 106.8095, -6.2615, 106.8147);
  assert.ok(crossBranch > 3000 && crossBranch < 4000);
});

test('Shift late arrival and early departure calculations handle grace periods and overnight shifts', () => {
  // Shift starts 09:00 (540m), 10m grace
  assert.equal(computeLateMinutes(540, '09:00', 10), 0);
  assert.equal(computeLateMinutes(550, '09:00', 10), 0);
  assert.equal(computeLateMinutes(551, '09:00', 10), 11);

  // Day shift ends 17:00 (1020m), 15m early threshold
  assert.equal(computeEarlyDepartureMinutes(1020, '17:00', 15, false), 0);
  assert.equal(computeEarlyDepartureMinutes(1005, '17:00', 15, false), 0);
  assert.equal(computeEarlyDepartureMinutes(990, '17:00', 15, false), 30);

  // Overnight shift ends 02:00 (120m), employee checks out at 01:00 (60m) => 60m early
  assert.equal(computeEarlyDepartureMinutes(60, '02:00', 15, true), 60);
  assert.equal(computeEarlyDepartureMinutes(125, '02:00', 15, true), 0);
});

test('Timezone date & minutes calculation handles UTC and Asia/Jakarta cleanly', () => {
  // 2026-12-29 18:30 UTC == 2026-12-30 01:30 WIB (Asia/Jakarta, UTC+7)
  const dt = new Date('2026-12-29T18:30:00Z');
  const jakarta = getLocalDateAndMinutes(dt, 'Asia/Jakarta');
  assert.equal(jakarta.workDate, '2026-12-30');
  assert.equal(jakarta.minutesOfDay, 90);
});

test('CSV export sanitizer neutralizes spreadsheet formula injection', () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), `"'+SUM(A1:A2)"`);
  assert.equal(sanitizeCsvCell('-100'), `"'-100"`);
  assert.equal(sanitizeCsvCell('@alert(1)'), `"'@alert(1)"`);
  assert.equal(sanitizeCsvCell('BONMANCHE Senopati'), `"BONMANCHE Senopati"`);
});
