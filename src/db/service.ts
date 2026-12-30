import crypto from 'node:crypto';
import { and, desc, eq, gte, isNull, lte, ne, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  attendanceEvents,
  attendanceRecords,
  auditLogs,
  employees,
  outlets,
  qrTokens,
  scannerDevices,
  shiftAssignments,
  shifts,
  systemSettings,
} from './schema.ts';
import {
  computeEarlyDepartureMinutes,
  computeLateMinutes,
  generateSignedQrPayload,
  getLocalDateAndMinutes,
  haversineDistanceMeters,
  sha256Hex,
  validateGpsCoordinates,
  verifySignedQrFormat,
} from '../lib/attendance-utils.ts';
import type { EmployeeProfile, UserRole } from '../middleware/auth.ts';

const OWNER_EMAIL = 'aldiofajarpm@gmail.com';

function wrapDbError(context: string, error: unknown): never {
  console.error(`${context}:`, error);
  throw new Error('Database query failed. Please try again later.', { cause: error });
}

export async function getOrCreateSettings() {
  try {
    const [existing] = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, 'attendance_config'))
      .limit(1);

    if (existing) return existing;

    const [inserted] = await db
      .insert(systemSettings)
      .values({ key: 'attendance_config' })
      .onConflictDoNothing()
      .returning();

    if (inserted) return inserted;

    const [refetched] = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, 'attendance_config'))
      .limit(1);
    return refetched!;
  } catch (error) {
    wrapDbError('Failed to load system settings', error);
  }
}

export async function writeAuditLog(params: {
  actorEmployeeId?: number | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorEmployeeId: params.actorEmployeeId ?? null,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      details: JSON.stringify(params.details),
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function syncEmployeeForAuthUser(params: {
  uid: string;
  email: string;
  displayName?: string;
}): Promise<EmployeeProfile> {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();

    const [byUid] = await db
      .select()
      .from(employees)
      .where(eq(employees.authUid, params.uid))
      .limit(1);
    if (byUid) {
      const normalizedRole: UserRole = byUid.role === 'ADMIN' ? 'ADMIN' : 'EMPLOYEE';
      return {
        id: byUid.id,
        employeeCode: byUid.employeeCode,
        authUid: byUid.authUid,
        fullName: byUid.fullName,
        email: byUid.email,
        phone: byUid.phone,
        position: byUid.position,
        department: byUid.department,
        role: normalizedRole,
        outletId: byUid.outletId,
        shiftId: byUid.shiftId,
        employmentStatus: byUid.employmentStatus,
        hireDate: byUid.hireDate,
      };
    }

    const [byEmail] = await db
      .select()
      .from(employees)
      .where(sql`lower(${employees.email}) = ${normalizedEmail}`)
      .limit(1);

    if (byEmail) {
      // Jangan pindahkan profil yang sudah terikat ke akun lain
      if (byEmail.authUid && normalizedEmail !== OWNER_EMAIL) throw new Error('NOT_REGISTERED');
      const [updated] = await db
        .update(employees)
        .set({ authUid: params.uid, updatedAt: new Date() })
        .where(eq(employees.id, byEmail.id))
        .returning();
      const normalizedRole: UserRole = updated.role === 'ADMIN' ? 'ADMIN' : 'EMPLOYEE';
      return {
        id: updated.id,
        employeeCode: updated.employeeCode,
        authUid: updated.authUid,
        fullName: updated.fullName,
        email: updated.email,
        phone: updated.phone,
        position: updated.position,
        department: updated.department,
        role: normalizedRole,
        outletId: updated.outletId,
        shiftId: updated.shiftId,
        employmentStatus: updated.employmentStatus,
        hireDate: updated.hireDate,
      };
    }

    // Tidak ada pendaftaran otomatis: hanya email owner yang boleh membuat admin pertama
    if (normalizedEmail !== OWNER_EMAIL) {
      throw new Error('NOT_REGISTERED');
    }
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(employees);

    const isInitialAdmin = true;
    const assignedRole: UserRole = isInitialAdmin ? 'ADMIN' : 'EMPLOYEE';
    const nextNum = Number(count) + 1;
    const code = `BM-${String(nextNum).padStart(3, '0')}`;
    const today = new Date().toISOString().slice(0, 10);
    const fallbackName =
      params.displayName?.trim() ||
      normalizedEmail.split('@')[0]?.replace(/[._-]+/g, ' ') ||
      'Team Member';

    const [created] = await db
      .insert(employees)
      .values({
        employeeCode: `${code}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`.slice(0, 12),
        authUid: params.uid,
        fullName: fallbackName,
        email: normalizedEmail,
        position: isInitialAdmin ? 'Operations Administrator' : 'Team Member',
        department: isInitialAdmin ? 'Management' : 'Operations',
        role: assignedRole,
        employmentStatus: 'ACTIVE',
        hireDate: today,
      })
      .returning();

    await writeAuditLog({
      actorEmployeeId: created.id,
      actorEmail: created.email,
      actorRole: created.role,
      action: 'EMPLOYEE_AUTO_PROVISIONED',
      entityType: 'employee',
      entityId: created.id,
      details: { role: created.role, employeeCode: created.employeeCode },
    });

    return {
      id: created.id,
      employeeCode: created.employeeCode,
      authUid: created.authUid,
      fullName: created.fullName,
      email: created.email,
      phone: created.phone,
      position: created.position,
      department: created.department,
      role: created.role as UserRole,
      outletId: created.outletId,
      shiftId: created.shiftId,
      employmentStatus: created.employmentStatus,
      hireDate: created.hireDate,
    };
  } catch (error) {
    wrapDbError('Failed to sync authenticated employee', error);
  }
}

export async function generateEmployeeQrToken(employeeId: number) {
  try {
    const settings = await getOrCreateSettings();
    const ttlSeconds = Math.max(15, Math.min(120, settings.qrTtlSeconds || 30));

    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!emp) {
      throw new Error('EMPLOYEE_NOT_FOUND');
    }
    if (emp.employmentStatus !== 'ACTIVE' && emp.employmentStatus !== 'PROBATION') {
      throw new Error('EMPLOYEE_INACTIVE');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const { qrPayload, tokenRef, tokenHash } = generateSignedQrPayload(expiresAt.getTime());

    await db.transaction(async (tx) => {
      // Revoke any previous unused tokens for this employee so only the current QR works
      await tx
        .update(qrTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(qrTokens.employeeId, employeeId),
            isNull(qrTokens.usedAt),
            isNull(qrTokens.revokedAt),
          ),
        );

      await tx.insert(qrTokens).values({
        employeeId,
        tokenRef,
        tokenHash,
        expiresAt,
      });
    });

    return {
      qrPayload,
      tokenRef,
      issuedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      serverTime: now.toISOString(),
      ttlSeconds,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'EMPLOYEE_NOT_FOUND' || error.message === 'EMPLOYEE_INACTIVE')
    ) {
      throw error;
    }
    wrapDbError('Failed to generate QR token', error);
  }
}

export async function getQrTokenStatus(employeeId: number, tokenRef: string) {
  try {
    const [token] = await db
      .select({
        tokenRef: qrTokens.tokenRef,
        expiresAt: qrTokens.expiresAt,
        usedAt: qrTokens.usedAt,
        revokedAt: qrTokens.revokedAt,
      })
      .from(qrTokens)
      .where(and(eq(qrTokens.tokenRef, tokenRef), eq(qrTokens.employeeId, employeeId)))
      .limit(1);

    if (!token) {
      return { status: 'NOT_FOUND' as const, usedAt: null, lastEvent: null };
    }

    if (token.usedAt) {
      const [lastEvent] = await db
        .select({
          action: attendanceEvents.action,
          result: attendanceEvents.result,
          message: attendanceEvents.message,
          createdAt: attendanceEvents.createdAt,
        })
        .from(attendanceEvents)
        .where(
          and(
            eq(attendanceEvents.employeeId, employeeId),
            eq(attendanceEvents.result, 'SUCCESS'),
          ),
        )
        .orderBy(desc(attendanceEvents.createdAt))
        .limit(1);

      return {
        status: 'USED' as const,
        usedAt: token.usedAt.toISOString(),
        lastEvent: lastEvent
          ? {
              action: lastEvent.action,
              result: lastEvent.result,
              message: lastEvent.message,
              createdAt: lastEvent.createdAt.toISOString(),
            }
          : null,
      };
    }

    if (token.revokedAt) {
      return { status: 'REVOKED' as const, usedAt: null, lastEvent: null };
    }

    if (Date.now() > token.expiresAt.getTime()) {
      return { status: 'EXPIRED' as const, usedAt: null, lastEvent: null };
    }

    return { status: 'ACTIVE' as const, usedAt: null, lastEvent: null };
  } catch (error) {
    wrapDbError('Failed to check QR token status', error);
  }
}

export interface ScanRequestInput {
  qrPayload: string;
  outletId: number;
  scannerDeviceId?: number | null;
  scannerEmployeeId?: number | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ScanResultPayload {
  success: boolean;
  action: 'CHECK_IN' | 'CHECK_OUT' | 'REJECTED';
  reasonCode: string;
  message: string;
  timestamp: string;
  distanceMeters: number | null;
  employee: {
    id: number;
    employeeCode: string;
    fullName: string;
    position: string;
    department: string;
  } | null;
  outlet: {
    id: number;
    code: string;
    name: string;
  } | null;
  attendance: {
    id: number;
    status: string;
    workDate: string;
    lateMinutes: number;
    earlyDepartureMinutes: number;
    workMinutes: number | null;
  } | null;
}

async function recordRejectedEvent(params: {
  employeeId?: number | null;
  outletId?: number | null;
  scannerDeviceId?: number | null;
  reasonCode: string;
  message: string;
  distanceMeters?: number | null;
  lat?: number | null;
  lng?: number | null;
}) {
  try {
    await db.insert(attendanceEvents).values({
      employeeId: params.employeeId ?? null,
      outletId: params.outletId ?? null,
      scannerDeviceId: params.scannerDeviceId ?? null,
      attendanceRecordId: null,
      action: 'REJECTED',
      result: 'FAILURE',
      reasonCode: params.reasonCode,
      message: params.message,
      distanceMeters: params.distanceMeters ?? null,
      recordedLat: params.lat ?? null,
      recordedLng: params.lng ?? null,
    });
  } catch (error) {
    console.error('Failed to record rejected scan event:', error);
  }
}

export async function processAttendanceScan(
  input: ScanRequestInput,
): Promise<ScanResultPayload> {
  const serverNow = new Date();
  const settings = await getOrCreateSettings();

  const [outlet] = await db
    .select()
    .from(outlets)
    .where(eq(outlets.id, input.outletId))
    .limit(1);

  if (!outlet || !outlet.isActive) {
    const msg = 'Scanner outlet is not active or does not exist.';
    await recordRejectedEvent({
      outletId: input.outletId,
      scannerDeviceId: input.scannerDeviceId,
      reasonCode: 'INVALID_OUTLET',
      message: msg,
      lat: input.latitude,
      lng: input.longitude,
    });
    return {
      success: false,
      action: 'REJECTED',
      reasonCode: 'INVALID_OUTLET',
      message: msg,
      timestamp: serverNow.toISOString(),
      distanceMeters: null,
      employee: null,
      outlet: null,
      attendance: null,
    };
  }

  const outletSummary = { id: outlet.id, code: outlet.code, name: outlet.name };
  const formatCheck = verifySignedQrFormat(input.qrPayload);
  if (!formatCheck.validFormat) {
    const msg = 'Unrecognized QR code format.';
    await recordRejectedEvent({
      outletId: outlet.id,
      scannerDeviceId: input.scannerDeviceId,
      reasonCode: 'INVALID_QR',
      message: msg,
      lat: input.latitude,
      lng: input.longitude,
    });
    return {
      success: false,
      action: 'REJECTED',
      reasonCode: 'INVALID_QR',
      message: msg,
      timestamp: serverNow.toISOString(),
      distanceMeters: null,
      employee: null,
      outlet: outletSummary,
      attendance: null,
    };
  }

  if (!formatCheck.signatureValid) {
    const msg = 'QR code signature verification failed.';
    await recordRejectedEvent({
      outletId: outlet.id,
      scannerDeviceId: input.scannerDeviceId,
      reasonCode: 'INVALID_SIGNATURE',
      message: msg,
      lat: input.latitude,
      lng: input.longitude,
    });
    return {
      success: false,
      action: 'REJECTED',
      reasonCode: 'INVALID_SIGNATURE',
      message: msg,
      timestamp: serverNow.toISOString(),
      distanceMeters: null,
      employee: null,
      outlet: outletSummary,
      attendance: null,
    };
  }

  const gpsCheck = validateGpsCoordinates(input.latitude, input.longitude);
  if (gpsCheck.state === 'INVALID') {
    await recordRejectedEvent({
      outletId: outlet.id,
      scannerDeviceId: input.scannerDeviceId,
      reasonCode: 'INVALID_GPS',
      message: gpsCheck.message,
      lat: typeof input.latitude === 'number' && Number.isFinite(input.latitude) ? input.latitude : null,
      lng: typeof input.longitude === 'number' && Number.isFinite(input.longitude) ? input.longitude : null,
    });
    return {
      success: false,
      action: 'REJECTED',
      reasonCode: 'INVALID_GPS',
      message: gpsCheck.message,
      timestamp: serverNow.toISOString(),
      distanceMeters: null,
      employee: null,
      outlet: outletSummary,
      attendance: null,
    };
  }

  const tokenHash = sha256Hex(input.qrPayload.trim());

  const computedDistance: number | null =
    gpsCheck.state === 'VALID'
      ? haversineDistanceMeters(
          gpsCheck.latitude,
          gpsCheck.longitude,
          outlet.latitude,
          outlet.longitude,
        )
      : null;

  // Transactionally validate & consume token with row-level locks
  try {
    const txResult = await db.transaction(async (tx) => {
      const tokenRes = await tx.execute(
        sql`SELECT *, (expires_at < NOW()) AS is_expired, NOW() AS db_now FROM qr_tokens WHERE token_hash = ${tokenHash} FOR UPDATE`,
      );
      const tokenRow = tokenRes.rows[0] as
        | {
            id: number;
            employee_id: number;
            expires_at: Date | string;
            used_at: Date | string | null;
            revoked_at: Date | string | null;
            is_expired: boolean;
            db_now: Date | string;
          }
        | undefined;

      if (!tokenRow) {
        return {
          rejected: true as const,
          employeeId: null,
          employee: null,
          reasonCode: 'INVALID_QR',
          message: 'QR token was not issued by this system.',
        };
      }

      const empRes = await tx.execute(
        sql`SELECT * FROM employees WHERE id = ${tokenRow.employee_id} FOR UPDATE`,
      );
      const empRow = empRes.rows[0] as
        | {
            id: number;
            employee_code: string;
            full_name: string;
            position: string;
            department: string;
            outlet_id: number | null;
            shift_id: number | null;
            employment_status: string;
          }
        | undefined;

      const empSummary = empRow
        ? {
            id: empRow.id,
            employeeCode: empRow.employee_code,
            fullName: empRow.full_name,
            position: empRow.position,
            department: empRow.department,
          }
        : null;

      if (!empRow) {
        return {
          rejected: true as const,
          employeeId: null,
          employee: null,
          reasonCode: 'UNAUTHORIZED_EMPLOYEE',
          message: 'Employee record linked to this QR was not found.',
        };
      }

      if (tokenRow.used_at) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'USED_QR',
          message: 'This QR code has already been used. Please wait for the next rotation.',
        };
      }

      if (tokenRow.revoked_at) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'EXPIRED_QR',
          message: 'This QR code was replaced by a newer code. Please show the latest QR.',
        };
      }

      const expiresAtMs = new Date(tokenRow.expires_at).getTime();
      if (
        formatCheck.expiresAtMs !== null &&
        Math.abs(formatCheck.expiresAtMs - expiresAtMs) > 1000
      ) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'INVALID_SIGNATURE',
          message: 'QR expiration timestamp does not match server record.',
        };
      }
      if (tokenRow.is_expired || new Date(tokenRow.db_now).getTime() > expiresAtMs) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'EXPIRED_QR',
          message: 'QR code has expired. Please show the refreshed code.',
        };
      }

      if (
        empRow.employment_status !== 'ACTIVE' &&
        empRow.employment_status !== 'PROBATION'
      ) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'INACTIVE_EMPLOYEE',
          message: `Attendance blocked: employee status is ${empRow.employment_status}.`,
        };
      }

      if (settings.enforceOutletMatch && empRow.outlet_id && empRow.outlet_id !== outlet.id) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'OUTLET_MISMATCH',
          message: `Employee is not assigned to ${outlet.name}.`,
        };
      }

      if (settings.enforceGeofence) {
        if (computedDistance === null) {
          return {
            rejected: true as const,
            employeeId: empRow.id,
            employee: empSummary,
            reasonCode: 'MISSING_GPS',
            message: 'Location access is required to verify outlet geofence.',
          };
        }
        const radius = outlet.geofenceRadiusMeters || settings.defaultGeofenceMeters || 100;
        if (computedDistance > radius) {
          return {
            rejected: true as const,
            employeeId: empRow.id,
            employee: empSummary,
            reasonCode: 'OUTSIDE_GEOFENCE',
            message: `Outside permitted geofence (${computedDistance}m from ${outlet.name}, limit ${radius}m).`,
          };
        }
      }

      // Check duplicate cooldown from last successful event
      const cooldownSeconds = Math.max(5, settings.duplicateCooldownSeconds || 20);
      const [recentSuccess] = await tx
        .select({ createdAt: attendanceEvents.createdAt })
        .from(attendanceEvents)
        .where(
          and(
            eq(attendanceEvents.employeeId, empRow.id),
            eq(attendanceEvents.result, 'SUCCESS'),
          ),
        )
        .orderBy(desc(attendanceEvents.createdAt))
        .limit(1);

      if (
        recentSuccess &&
        serverNow.getTime() - recentSuccess.createdAt.getTime() < cooldownSeconds * 1000
      ) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'DUPLICATE_SCAN',
          message: `Duplicate scan ignored. Wait ${cooldownSeconds} seconds between scans.`,
        };
      }

      // Consume the token atomically
      const consumed = await tx
        .update(qrTokens)
        .set({
          usedAt: serverNow,
          usedByDeviceId: input.scannerDeviceId ?? null,
          usedByEmployeeId: input.scannerEmployeeId ?? null,
        })
        .where(and(eq(qrTokens.id, tokenRow.id), isNull(qrTokens.usedAt)))
        .returning({ id: qrTokens.id });

      if (consumed.length === 0) {
        return {
          rejected: true as const,
          employeeId: empRow.id,
          employee: empSummary,
          reasonCode: 'USED_QR',
          message: 'This QR code was just processed by another scanner.',
        };
      }

      const { workDate, minutesOfDay } = getLocalDateAndMinutes(serverNow, outlet.timezone);

      // Prefer planned shift from shift_assignments for this date; fall back to default employee shift
      const [plannedShift] = await tx
        .select({
          shiftId: shiftAssignments.shiftId,
          assignmentType: shiftAssignments.assignmentType,
        })
        .from(shiftAssignments)
        .where(
          and(
            eq(shiftAssignments.employeeId, empRow.id),
            eq(shiftAssignments.workDate, workDate),
          ),
        )
        .limit(1);

      const effectiveShiftId =
        plannedShift && plannedShift.assignmentType === 'SHIFT' && plannedShift.shiftId
          ? plannedShift.shiftId
          : empRow.shift_id;

      // Load shift for late/early checks
      const [assignedShift] = effectiveShiftId
        ? await tx.select().from(shifts).where(eq(shifts.id, effectiveShiftId)).limit(1)
        : [];

      // Look for open attendance record (no check-out yet)
      const [openRecord] = await tx
        .select()
        .from(attendanceRecords)
        .where(
          and(
            eq(attendanceRecords.employeeId, empRow.id),
            isNull(attendanceRecords.checkOutAt),
          ),
        )
        .orderBy(desc(attendanceRecords.checkInAt))
        .limit(1);

      if (openRecord) {
        // Process CHECK-OUT
        const workMinutes = Math.max(
          0,
          Math.round((serverNow.getTime() - openRecord.checkInAt.getTime()) / 60000),
        );
        const earlyMinutes = assignedShift
          ? computeEarlyDepartureMinutes(
              minutesOfDay,
              assignedShift.endTime,
              assignedShift.earlyDepartureThresholdMinutes,
              assignedShift.isOvernight,
            )
          : 0;

        const nextStatus = earlyMinutes > 0 ? 'EARLY_DEPARTURE' : 'COMPLETED';

        const [updated] = await tx
          .update(attendanceRecords)
          .set({
            checkOutAt: serverNow,
            checkOutLat: input.latitude ?? null,
            checkOutLng: input.longitude ?? null,
            checkOutDistanceMeters: computedDistance,
            checkOutDeviceId: input.scannerDeviceId ?? null,
            earlyDepartureMinutes: earlyMinutes,
            workMinutes,
            status: nextStatus,
            updatedAt: serverNow,
          })
          .where(eq(attendanceRecords.id, openRecord.id))
          .returning();

        const msg =
          earlyMinutes > 0
            ? `Checked out ${earlyMinutes} min before shift end.`
            : 'Check-out recorded successfully.';

        await tx.insert(attendanceEvents).values({
          employeeId: empRow.id,
          outletId: outlet.id,
          scannerDeviceId: input.scannerDeviceId ?? null,
          attendanceRecordId: updated.id,
          action: 'CHECK_OUT',
          result: 'SUCCESS',
          reasonCode: 'OK',
          message: msg,
          distanceMeters: computedDistance,
          recordedLat: input.latitude ?? null,
          recordedLng: input.longitude ?? null,
        });

        if (input.scannerDeviceId) {
          await tx
            .update(scannerDevices)
            .set({ lastSeenAt: serverNow })
            .where(eq(scannerDevices.id, input.scannerDeviceId));
        }

        return {
          rejected: false as const,
          action: 'CHECK_OUT' as const,
          message: msg,
          employee: empSummary!,
          attendance: {
            id: updated.id,
            status: updated.status,
            workDate: updated.workDate,
            lateMinutes: updated.lateMinutes,
            earlyDepartureMinutes: updated.earlyDepartureMinutes,
            workMinutes: updated.workMinutes,
          },
        };
      }

      // If multiple cycles per day disabled, check if already completed today
      if (!settings.allowMultipleCyclesPerDay) {
        const [todayDone] = await tx
          .select({ id: attendanceRecords.id })
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.employeeId, empRow.id),
              eq(attendanceRecords.workDate, workDate),
            ),
          )
          .limit(1);
        if (todayDone) {
          return {
            rejected: true as const,
            employeeId: empRow.id,
            employee: empSummary,
            reasonCode: 'ALREADY_COMPLETED',
            message: 'Attendance cycle for today is already completed.',
          };
        }
      }

      // Process CHECK-IN
      const grace = assignedShift?.gracePeriodMinutes ?? settings.defaultGracePeriodMinutes ?? 10;
      const lateMinutes = assignedShift
        ? computeLateMinutes(minutesOfDay, assignedShift.startTime, grace)
        : 0;
      const initialStatus = lateMinutes > 0 ? 'LATE' : 'PRESENT';

      const [created] = await tx
        .insert(attendanceRecords)
        .values({
          employeeId: empRow.id,
          outletId: outlet.id,
          shiftId: effectiveShiftId,
          workDate,
          checkInAt: serverNow,
          checkInLat: input.latitude ?? null,
          checkInLng: input.longitude ?? null,
          checkInDistanceMeters: computedDistance,
          checkInDeviceId: input.scannerDeviceId ?? null,
          status: initialStatus,
          lateMinutes,
        })
        .returning();

      const msg =
        lateMinutes > 0
          ? `Checked in (${lateMinutes} min late).`
          : 'Check-in recorded on time.';

      await tx.insert(attendanceEvents).values({
        employeeId: empRow.id,
        outletId: outlet.id,
        scannerDeviceId: input.scannerDeviceId ?? null,
        attendanceRecordId: created.id,
        action: 'CHECK_IN',
        result: 'SUCCESS',
        reasonCode: 'OK',
        message: msg,
        distanceMeters: computedDistance,
        recordedLat: input.latitude ?? null,
        recordedLng: input.longitude ?? null,
      });

      if (input.scannerDeviceId) {
        await tx
          .update(scannerDevices)
          .set({ lastSeenAt: serverNow })
          .where(eq(scannerDevices.id, input.scannerDeviceId));
      }

      return {
        rejected: false as const,
        action: 'CHECK_IN' as const,
        message: msg,
        employee: empSummary!,
        attendance: {
          id: created.id,
          status: created.status,
          workDate: created.workDate,
          lateMinutes: created.lateMinutes,
          earlyDepartureMinutes: created.earlyDepartureMinutes,
          workMinutes: null,
        },
      };
    });

    if (txResult.rejected) {
      await recordRejectedEvent({
        employeeId: txResult.employeeId,
        outletId: outlet.id,
        scannerDeviceId: input.scannerDeviceId,
        reasonCode: txResult.reasonCode,
        message: txResult.message,
        distanceMeters: computedDistance,
        lat: input.latitude,
        lng: input.longitude,
      });
      return {
        success: false,
        action: 'REJECTED',
        reasonCode: txResult.reasonCode,
        message: txResult.message,
        timestamp: serverNow.toISOString(),
        distanceMeters: computedDistance,
        employee: txResult.employee,
        outlet: outletSummary,
        attendance: null,
      };
    }

    return {
      success: true,
      action: txResult.action,
      reasonCode: 'OK',
      message: txResult.message,
      timestamp: serverNow.toISOString(),
      distanceMeters: computedDistance,
      employee: txResult.employee,
      outlet: outletSummary,
      attendance: txResult.attendance,
    };
  } catch (error) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ??
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      const msg = 'Concurrent duplicate scan detected. Please try again with a fresh QR code.';
      await recordRejectedEvent({
        outletId: outlet.id,
        scannerDeviceId: input.scannerDeviceId,
        reasonCode: 'DUPLICATE_SCAN',
        message: msg,
        distanceMeters: computedDistance,
        lat: input.latitude,
        lng: input.longitude,
      });
      return {
        success: false,
        action: 'REJECTED',
        reasonCode: 'DUPLICATE_SCAN',
        message: msg,
        timestamp: serverNow.toISOString(),
        distanceMeters: computedDistance,
        employee: null,
        outlet: outletSummary,
        attendance: null,
      };
    }
    wrapDbError('Failed to process attendance scan transaction', error);
  }
}

export async function getDashboardData(_employee: EmployeeProfile) {
  try {
    const outletFilter: number | null = null;

    const allOutlets = await db.select().from(outlets).orderBy(outlets.name);
    const activeTz = allOutlets[0]?.timezone ?? 'Asia/Jakarta';
    const today = getLocalDateAndMinutes(new Date(), activeTz).workDate;
    const activeEmployeesQuery = outletFilter
      ? db
          .select()
          .from(employees)
          .where(
            and(
              ne(employees.employmentStatus, 'INACTIVE'),
              eq(employees.outletId, outletFilter),
            ),
          )
      : db.select().from(employees).where(ne(employees.employmentStatus, 'INACTIVE'));

    const activeEmployees = await activeEmployeesQuery;
    const todayRecords = outletFilter
      ? await db
          .select()
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.workDate, today),
              eq(attendanceRecords.outletId, outletFilter),
            ),
          )
      : await db
          .select()
          .from(attendanceRecords)
          .where(eq(attendanceRecords.workDate, today));

    const openRecords = outletFilter
      ? await db
          .select({ employeeId: attendanceRecords.employeeId })
          .from(attendanceRecords)
          .where(
            and(
              isNull(attendanceRecords.checkOutAt),
              eq(attendanceRecords.outletId, outletFilter),
            ),
          )
      : await db
          .select({ employeeId: attendanceRecords.employeeId })
          .from(attendanceRecords)
          .where(isNull(attendanceRecords.checkOutAt));

    const presentIds = new Set(todayRecords.map((r) => r.employeeId));
    const lateIds = new Set(
      todayRecords.filter((r) => r.lateMinutes > 0).map((r) => r.employeeId),
    );
    const workingIds = new Set(openRecords.map((r) => r.employeeId));

    const totalEmployees = activeEmployees.length;
    const presentToday = presentIds.size;
    const lateArrivals = lateIds.size;
    const absentEmployees = Math.max(0, totalEmployees - presentToday);
    const currentlyWorking = workingIds.size;

    const recentEventsRows = await db
      .select({
        id: attendanceEvents.id,
        action: attendanceEvents.action,
        result: attendanceEvents.result,
        reasonCode: attendanceEvents.reasonCode,
        message: attendanceEvents.message,
        distanceMeters: attendanceEvents.distanceMeters,
        createdAt: attendanceEvents.createdAt,
        employeeName: employees.fullName,
        employeeCode: employees.employeeCode,
        employeePosition: employees.position,
        outletName: outlets.name,
        outletId: attendanceEvents.outletId,
      })
      .from(attendanceEvents)
      .leftJoin(employees, eq(attendanceEvents.employeeId, employees.id))
      .leftJoin(outlets, eq(attendanceEvents.outletId, outlets.id))
      .where(outletFilter ? eq(attendanceEvents.outletId, outletFilter) : undefined)
      .orderBy(desc(attendanceEvents.createdAt))
      .limit(15);

    const visibleOutlets = outletFilter
      ? allOutlets.filter((o) => o.id === outletFilter)
      : allOutlets;

    const outletSummary = visibleOutlets.map((o) => {
      const assigned = activeEmployees.filter((e) => e.outletId === o.id).length;
      const present = new Set(
        todayRecords.filter((r) => r.outletId === o.id).map((r) => r.employeeId),
      ).size;
      const late = new Set(
        todayRecords
          .filter((r) => r.outletId === o.id && r.lateMinutes > 0)
          .map((r) => r.employeeId),
      ).size;
      return {
        id: o.id,
        code: o.code,
        name: o.name,
        city: o.city,
        geofenceRadiusMeters: o.geofenceRadiusMeters,
        assigned,
        present,
        late,
        absent: Math.max(0, assigned - present),
      };
    });

    return {
      date: today,
      kpis: {
        totalEmployees,
        presentToday,
        lateArrivals,
        absentEmployees,
        currentlyWorking,
      },
      outletSummary,
      recentEvents: recentEventsRows.map((ev) => ({
        ...ev,
        createdAt: ev.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    wrapDbError('Failed to compute dashboard metrics', error);
  }
}

export async function getReportsData(params: {
  range: 'daily' | 'weekly' | 'monthly';
  date: string;
  outletId?: number | null;
  role: UserRole;
  userOutletId: number | null;
}) {
  try {
    const endDate = new Date(`${params.date}T23:59:59Z`);
    const startDateObj = new Date(`${params.date}T00:00:00Z`);
    if (params.range === 'weekly') {
      startDateObj.setUTCDate(startDateObj.getUTCDate() - 6);
    } else if (params.range === 'monthly') {
      startDateObj.setUTCDate(startDateObj.getUTCDate() - 29);
    }
    const startDate = startDateObj.toISOString().slice(0, 10);
    const endDateStr = endDate.toISOString().slice(0, 10);

    const effectiveOutletId = params.outletId ?? null;

    const conditions = [
      gte(attendanceRecords.workDate, startDate),
      lte(attendanceRecords.workDate, endDateStr),
    ];
    if (effectiveOutletId) {
      conditions.push(eq(attendanceRecords.outletId, effectiveOutletId));
    }

    const rows = await db
      .select({
        id: attendanceRecords.id,
        workDate: attendanceRecords.workDate,
        checkInAt: attendanceRecords.checkInAt,
        checkOutAt: attendanceRecords.checkOutAt,
        status: attendanceRecords.status,
        lateMinutes: attendanceRecords.lateMinutes,
        earlyDepartureMinutes: attendanceRecords.earlyDepartureMinutes,
        workMinutes: attendanceRecords.workMinutes,
        employeeId: employees.id,
        employeeCode: employees.employeeCode,
        employeeName: employees.fullName,
        department: employees.department,
        position: employees.position,
        outletId: outlets.id,
        outletName: outlets.name,
        shiftName: shifts.name,
      })
      .from(attendanceRecords)
      .innerJoin(employees, eq(attendanceRecords.employeeId, employees.id))
      .innerJoin(outlets, eq(attendanceRecords.outletId, outlets.id))
      .leftJoin(shifts, eq(attendanceRecords.shiftId, shifts.id))
      .where(and(...conditions))
      .orderBy(desc(attendanceRecords.workDate), desc(attendanceRecords.checkInAt));

    // Per-employee rollup
    const byEmployee = new Map<
      number,
      {
        employeeId: number;
        employeeCode: string;
        employeeName: string;
        position: string;
        outletName: string;
        totalDays: number;
        lateDays: number;
        totalLateMinutes: number;
        earlyDepartures: number;
        totalWorkMinutes: number;
      }
    >();

    for (const r of rows) {
      const existing = byEmployee.get(r.employeeId) ?? {
        employeeId: r.employeeId,
        employeeCode: r.employeeCode,
        employeeName: r.employeeName,
        position: r.position,
        outletName: r.outletName,
        totalDays: 0,
        lateDays: 0,
        totalLateMinutes: 0,
        earlyDepartures: 0,
        totalWorkMinutes: 0,
      };
      existing.totalDays += 1;
      if (r.lateMinutes > 0) {
        existing.lateDays += 1;
        existing.totalLateMinutes += r.lateMinutes;
      }
      if (r.earlyDepartureMinutes > 0) {
        existing.earlyDepartures += 1;
      }
      existing.totalWorkMinutes += r.workMinutes ?? 0;
      byEmployee.set(r.employeeId, existing);
    }

    return {
      startDate,
      endDate: endDateStr,
      summary: {
        totalRecords: rows.length,
        onTimeCount: rows.filter((r) => r.lateMinutes === 0).length,
        lateCount: rows.filter((r) => r.lateMinutes > 0).length,
        earlyDepartureCount: rows.filter((r) => r.earlyDepartureMinutes > 0).length,
        totalWorkHours: Number(
          (rows.reduce((sum, r) => sum + (r.workMinutes ?? 0), 0) / 60).toFixed(1),
        ),
      },
      records: rows.map((r) => ({
        ...r,
        checkInAt: r.checkInAt.toISOString(),
        checkOutAt: r.checkOutAt ? r.checkOutAt.toISOString() : null,
      })),
      employeeRollup: Array.from(byEmployee.values()).sort(
        (a, b) => b.totalDays - a.totalDays,
      ),
    };
  } catch (error) {
    wrapDbError('Failed to generate attendance report', error);
  }
}

export async function createStarterOutletsAndShifts(actor: EmployeeProfile) {
  try {
    const starterOutlets = [
      {
        code: 'BON-JKR',
        name: 'BONMANCHE AUTODETAILING',
        address: 'Jl. Kemang Sari No.94B, RT.004/RW.007, Jatikramat, Kec. Jatiasih',
        city: 'Kota Bekasi, Jawa Barat 17421',
        timezone: 'Asia/Jakarta',
        latitude: -6.272058,
        longitude: 106.937461,
        geofenceRadiusMeters: 150,
      },
    ];

    const starterShifts = [
      {
        code: 'SH-MRN',
        name: 'Morning Prep',
        startTime: '07:00',
        endTime: '15:00',
        gracePeriodMinutes: 10,
        earlyDepartureThresholdMinutes: 15,
        isOvernight: false,
      },
      {
        code: 'SH-MID',
        name: 'Lunch Service',
        startTime: '10:00',
        endTime: '18:00',
        gracePeriodMinutes: 10,
        earlyDepartureThresholdMinutes: 15,
        isOvernight: false,
      },
      {
        code: 'SH-DIN',
        name: 'Dinner Service',
        startTime: '15:00',
        endTime: '23:00',
        gracePeriodMinutes: 10,
        earlyDepartureThresholdMinutes: 15,
        isOvernight: false,
      },
    ];

    let createdOutlets = 0;
    let createdShifts = 0;

    for (const o of starterOutlets) {
      const inserted = await db
        .insert(outlets)
        .values(o)
        .onConflictDoNothing()
        .returning({ id: outlets.id });
      if (inserted.length > 0) createdOutlets += 1;
    }

    for (const s of starterShifts) {
      const inserted = await db
        .insert(shifts)
        .values(s)
        .onConflictDoNothing()
        .returning({ id: shifts.id });
      if (inserted.length > 0) createdShifts += 1;
    }

    // Assign first outlet & shift to actor if unassigned
    if (!actor.outletId || !actor.shiftId) {
      const [firstOutlet] = await db.select().from(outlets).orderBy(outlets.id).limit(1);
      const [firstShift] = await db.select().from(shifts).orderBy(shifts.id).limit(1);
      if (firstOutlet && firstShift) {
        await db
          .update(employees)
          .set({
            outletId: actor.outletId ?? firstOutlet.id,
            shiftId: actor.shiftId ?? firstShift.id,
            updatedAt: new Date(),
          })
          .where(eq(employees.id, actor.id));
      }
    }

    await writeAuditLog({
      actorEmployeeId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STARTER_STRUCTURE_CREATED',
      entityType: 'system',
      details: { createdOutlets, createdShifts },
    });

    return { createdOutlets, createdShifts };
  } catch (error) {
    wrapDbError('Failed to create starter outlets and shifts', error);
  }
}
