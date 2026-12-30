import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { and, desc, eq, gte, ilike, inArray, lte, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  attendanceEvents,
  attendanceRecords,
  auditLogs,
  employees,
  outlets,
  scannerDevices,
  shiftAssignments,
  shifts,
  systemSettings,
} from './src/db/schema.ts';
import {
  createStarterOutletsAndShifts,
  generateEmployeeQrToken,
  getDashboardData,
  getOrCreateSettings,
  getQrTokenStatus,
  getReportsData,
  processAttendanceScan,
  syncEmployeeForAuthUser,
  writeAuditLog,
} from './src/db/service.ts';
import {
  hashSecret,
  requireAuth,
  requireRoles,
  requireScannerOrAuth,
  sanitizeCsvCell,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  getLocalDateAndMinutes,
  isQrSecretConfigured,
} from './src/lib/attendance-utils.ts';
import { createAuthUser, deleteAuthUser, updateAuthUser } from './src/lib/supabase-admin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
  next();
});
app.use(express.json({ limit: '256kb' }));

// Lightweight in-memory sliding-window rate limiter for high-sensitivity endpoints
function createRateLimiter(options: { windowMs: number; max: number; name: string }) {
  const buckets = new Map<string, number[]>();
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const kept = timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) buckets.delete(key);
      else buckets.set(key, kept);
    }
  }, options.windowMs);
  cleanup.unref();

  return (
    req: AuthRequest,
    res: express.Response,
    next: express.NextFunction,
  ): void => {
    const id =
      req.scannerDevice
        ? `dev:${req.scannerDevice.id}`
        : req.user?.uid
          ? `usr:${req.user.uid}`
          : `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    const bucketKey = `${options.name}:${id}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (buckets.get(bucketKey) ?? []).filter((t) => t > cutoff);
    if (recent.length >= options.max) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }
    recent.push(now);
    buckets.set(bucketKey, recent);
    next();
  };
}

const scanRateLimiter = createRateLimiter({ windowMs: 60_000, max: 60, name: 'scan' });
const qrRateLimiter = createRateLimiter({ windowMs: 60_000, max: 30, name: 'qr' });

// Attach synced employee record after Supabase token verification
const attachEmployee = async (
  req: AuthRequest,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> => {
  if (!req.user?.uid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    req.employee = await syncEmployeeForAuthUser({
      uid: req.user.uid,
      email: req.user.email ?? `${req.user.uid}@bonmanche.local`,
      displayName: req.user.name,
    });
    if (req.employee.employmentStatus === 'INACTIVE') {
      res.status(403).json({ error: 'This account is inactive. Contact your administrator.' });
      return;
    }
    next();
  } catch (error) {
    if (error instanceof Error && /NOT_REGISTERED/.test(`${error.message} ${String(error.cause ?? '')}`)) {
      res.status(403).json({ error: 'This account is not registered as staff.' });
      return;
    }
    console.error('Failed to attach employee profile:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
};

// --- Validation Schemas ---
const outletSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(3).max(240),
  city: z.string().trim().min(2).max(80),
  timezone: z.string().trim().min(3).max(64).default('Asia/Jakarta'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  geofenceRadiusMeters: z.number().int().min(15).max(5000).default(100),
  isActive: z.boolean().default(true),
});

const shiftSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(100),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  gracePeriodMinutes: z.number().int().min(0).max(120).default(10),
  earlyDepartureThresholdMinutes: z.number().int().min(0).max(180).default(15),
  isOvernight: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

const employeeCreateSchema = z.object({
  employeeCode: z.string().trim().min(2).max(32),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().min(5).max(160).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
  phone: z.string().trim().max(32).optional().nullable(),
  position: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(60),
  role: z.enum(['ADMIN', 'EMPLOYEE']).default('EMPLOYEE'),
  outletId: z.number().int().positive().nullable().optional(),
  shiftId: z.number().int().positive().nullable().optional(),
  employmentStatus: z.enum(['ACTIVE', 'PROBATION', 'ON_LEAVE', 'INACTIVE']).default('ACTIVE'),
  hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const passwordField = z.string().min(8).max(72).optional();
const employeeUpdateSchema = employeeCreateSchema.partial().extend({ password: passwordField });

const scannerDeviceCreateSchema = z.object({
  deviceCode: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(100),
  outletId: z.number().int().positive(),
});

const scanProcessSchema = z
  .object({
    qrPayload: z.string().trim().min(10).max(512),
    outletId: z.number().int().positive().optional(),
    scannerDeviceId: z.number().int().positive().optional().nullable(),
    latitude: z.number().finite().min(-90).max(90).optional().nullable(),
    longitude: z.number().finite().min(-180).max(180).optional().nullable(),
  })
  .refine(
    (d) =>
      (d.latitude == null && d.longitude == null) ||
      (typeof d.latitude === 'number' && typeof d.longitude === 'number'),
    { message: 'Both latitude and longitude must be provided together.' },
  );

const attendanceCorrectionSchema = z.object({
  status: z.enum(['PRESENT', 'LATE', 'EARLY_DEPARTURE', 'COMPLETED', 'CORRECTED']),
  checkInAt: z.string().optional(),
  checkOutAt: z.string().nullable().optional(),
  lateMinutes: z.number().int().min(0).max(720).optional(),
  notes: z.string().trim().min(3).max(500),
});

const settingsUpdateSchema = z.object({
  qrTtlSeconds: z.number().int().min(15).max(120),
  duplicateCooldownSeconds: z.number().int().min(5).max(300),
  defaultGeofenceMeters: z.number().int().min(15).max(5000),
  defaultGracePeriodMinutes: z.number().int().min(0).max(120),
  enforceGeofence: z.boolean(),
  enforceOutletMatch: z.boolean(),
  allowMultipleCyclesPerDay: z.boolean(),
});

// --- Health Route ---
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    qrSecretConfigured: isQrSecretConfigured(),
  });
});

// --- Current Authenticated User Profile ---
app.get('/api/me', requireAuth, attachEmployee, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    const [outlet] = emp.outletId
      ? await db.select().from(outlets).where(eq(outlets.id, emp.outletId)).limit(1)
      : [];
    const [shift] = emp.shiftId
      ? await db.select().from(shifts).where(eq(shifts.id, emp.shiftId)).limit(1)
      : [];
    const settings = await getOrCreateSettings();

    res.json({
      employee: {
        ...emp,
        outletName: outlet?.name ?? null,
        outletCode: outlet?.code ?? null,
        outletCity: outlet?.city ?? null,
        shiftName: shift?.name ?? null,
        shiftStart: shift?.startTime ?? null,
        shiftEnd: shift?.endTime ?? null,
      },
      settings: {
        qrTtlSeconds: settings.qrTtlSeconds,
        enforceGeofence: settings.enforceGeofence,
        enforceOutletMatch: settings.enforceOutletMatch,
      },
    });
  } catch (error) {
    console.error('Error in /api/me:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

// --- Starter Outlets & Shifts Setup (ADMIN only, idempotent, zero fake attendance) ---
app.post(
  '/api/setup/starter-structure',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    try {
      const result = await createStarterOutletsAndShifts(req.employee!);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to initialize structure';
      res.status(500).json({ error: msg });
    }
  },
);

// --- Dashboard ---
app.get(
  '/api/dashboard',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    try {
      const data = await getDashboardData(req.employee!);
      res.json(data);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load dashboard';
      res.status(500).json({ error: msg });
    }
  },
);

// --- Dynamic QR Token Generation (Employee Personal Card) ---
app.post('/api/qr/generate', requireAuth, qrRateLimiter, attachEmployee, async (req: AuthRequest, res) => {
  try {
    const result = await generateEmployeeQrToken(req.employee!.id);
    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'EMPLOYEE_INACTIVE') {
      res.status(403).json({ error: 'Your employee account is not active for attendance.' });
      return;
    }
    const msg = error instanceof Error ? error.message : 'Failed to generate QR code';
    res.status(500).json({ error: msg });
  }
});

app.get(
  '/api/qr/status/:tokenRef',
  requireAuth,
  attachEmployee,
  async (req: AuthRequest, res) => {
    try {
      const tokenRef = String(req.params['tokenRef'] ?? '');
      if (!tokenRef) {
        res.status(400).json({ error: 'Missing token reference' });
        return;
      }
      const status = await getQrTokenStatus(req.employee!.id, tokenRef);
      res.json(status);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to check QR status';
      res.status(500).json({ error: msg });
    }
  },
);

// --- Personal Attendance History ---
app.get('/api/my-attendance', requireAuth, attachEmployee, async (req: AuthRequest, res) => {
  try {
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
        checkInDistanceMeters: attendanceRecords.checkInDistanceMeters,
        outletName: outlets.name,
        shiftName: shifts.name,
        notes: attendanceRecords.notes,
      })
      .from(attendanceRecords)
      .innerJoin(outlets, eq(attendanceRecords.outletId, outlets.id))
      .leftJoin(shifts, eq(attendanceRecords.shiftId, shifts.id))
      .where(eq(attendanceRecords.employeeId, req.employee!.id))
      .orderBy(desc(attendanceRecords.checkInAt))
      .limit(45);

    res.json({
      records: rows.map((r) => ({
        ...r,
        checkInAt: r.checkInAt.toISOString(),
        checkOutAt: r.checkOutAt ? r.checkOutAt.toISOString() : null,
      })),
    });
  } catch (error) {
    console.error('Failed to fetch personal attendance:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

// --- Employee Self Profile Update (phone only; never allows role changes) ---
app.patch('/api/my-profile', requireAuth, attachEmployee, async (req: AuthRequest, res) => {
  if (req.body && typeof req.body === 'object' && 'role' in req.body) {
    res.status(403).json({ error: 'Forbidden: Users cannot modify their own role.' });
    return;
  }
  const phoneSchema = z.object({
    phone: z.string().trim().max(32).nullable(),
  });
  const parsed = phoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid phone number.' });
    return;
  }
  try {
    const [updated] = await db
      .update(employees)
      .set({
        phone: parsed.data.phone && parsed.data.phone.length > 0 ? parsed.data.phone : null,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, req.employee!.id))
      .returning({ id: employees.id, phone: employees.phone });
    res.json({ profile: updated });
  } catch (error) {
    console.error('Failed to update personal profile:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

// --- Scanner Processing Endpoint (Tablet Device Key OR Admin) ---
app.post('/api/scanner/process', requireScannerOrAuth, scanRateLimiter, async (req: AuthRequest, res) => {
  const parsed = scanProcessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid scan payload', details: parsed.error.flatten() });
    return;
  }

  try {
    let targetOutletId: number | undefined = parsed.data.outletId;
    let scannerDeviceId: number | null = parsed.data.scannerDeviceId ?? null;
    let scannerEmployeeId: number | null = null;

    if (req.scannerDevice) {
      targetOutletId = req.scannerDevice.outletId;
      scannerDeviceId = req.scannerDevice.id;
    } else if (req.user?.uid) {
      const emp = await syncEmployeeForAuthUser({
        uid: req.user.uid,
        email: req.user.email ?? '',
        displayName: req.user.name,
      });
      if (emp.role !== 'ADMIN' || emp.employmentStatus === 'INACTIVE') {
        res.status(403).json({
          error: 'Forbidden: Only administrators or registered outlet scanner tablets may scan QR codes.',
        });
        return;
      }
      scannerEmployeeId = emp.id;
    }

    if (!targetOutletId) {
      res.status(400).json({ error: 'Outlet selection is required for scanning.' });
      return;
    }

    const result = await processAttendanceScan({
      qrPayload: parsed.data.qrPayload,
      outletId: targetOutletId,
      scannerDeviceId,
      scannerEmployeeId,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
    });

    res.status(result.success ? 200 : 422).json(result);
  } catch (error) {
    if (error instanceof Error && String(error.cause ?? '').includes('NOT_REGISTERED')) {
      res.status(403).json({ error: 'This account is not registered as staff.' });
      return;
    }
    const msg = error instanceof Error ? error.message : 'Scan processing failed';
    res.status(500).json({ error: msg });
  }
});

// --- Scanner Device Profile Verification (for Tablet Kiosk Mode) ---
app.get('/api/scanner/device-info', requireScannerOrAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.scannerDevice) {
      res.status(400).json({ error: 'Provide X-Scanner-Key header to verify a kiosk device.' });
      return;
    }
    const [outlet] = await db
      .select()
      .from(outlets)
      .where(eq(outlets.id, req.scannerDevice.outletId))
      .limit(1);
    res.json({
      device: req.scannerDevice,
      outlet: outlet ?? null,
    });
  } catch (error) {
    console.error('Failed to verify scanner device:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

// --- Scanner Devices CRUD ---
app.get(
  '/api/scanner-devices',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (_req: AuthRequest, res) => {
    try {
      const rows = await db
        .select({
          id: scannerDevices.id,
          deviceCode: scannerDevices.deviceCode,
          name: scannerDevices.name,
          outletId: scannerDevices.outletId,
          outletName: outlets.name,
          isActive: scannerDevices.isActive,
          lastSeenAt: scannerDevices.lastSeenAt,
          createdAt: scannerDevices.createdAt,
        })
        .from(scannerDevices)
        .innerJoin(outlets, eq(scannerDevices.outletId, outlets.id))
        .orderBy(desc(scannerDevices.createdAt));

      res.json({
        devices: rows.map((d) => ({
          ...d,
          lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
          createdAt: d.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('Failed to list scanner devices:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.post(
  '/api/scanner-devices',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = scannerDeviceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scanner device data', details: parsed.error.flatten() });
      return;
    }
    const emp = req.employee!;
    try {
      const [targetOutlet] = await db
        .select({ id: outlets.id, isActive: outlets.isActive })
        .from(outlets)
        .where(eq(outlets.id, parsed.data.outletId))
        .limit(1);
      if (!targetOutlet || !targetOutlet.isActive) {
        res.status(400).json({ error: 'Target outlet does not exist or is inactive.' });
        return;
      }
      const rawKey = `bms_${crypto.randomBytes(24).toString('base64url')}`;
      const tokenHash = hashSecret(rawKey);
      const [created] = await db
        .insert(scannerDevices)
        .values({
          deviceCode: parsed.data.deviceCode.toUpperCase(),
          name: parsed.data.name,
          outletId: parsed.data.outletId,
          tokenHash,
          registeredBy: emp.id,
        })
        .returning({
          id: scannerDevices.id,
          deviceCode: scannerDevices.deviceCode,
          name: scannerDevices.name,
          outletId: scannerDevices.outletId,
          isActive: scannerDevices.isActive,
          createdAt: scannerDevices.createdAt,
        });

      await writeAuditLog({
        actorEmployeeId: emp.id,
        actorEmail: emp.email,
        actorRole: emp.role,
        action: 'SCANNER_DEVICE_REGISTERED',
        entityType: 'scanner_device',
        entityId: created.id,
        details: { deviceCode: created.deviceCode, outletId: created.outletId },
      });

      res.status(201).json({
        device: { ...created, createdAt: created.createdAt.toISOString() },
        deviceKey: rawKey,
      });
    } catch (error) {
      const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        res.status(409).json({ error: 'Device code already exists.' });
        return;
      }
      console.error('Failed to register scanner device:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.patch(
  '/api/scanner-devices/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid device ID' });
      return;
    }
    const isActive = Boolean(req.body?.isActive);
    try {
      const [existing] = await db
        .select({
          id: scannerDevices.id,
          outletId: scannerDevices.outletId,
        })
        .from(scannerDevices)
        .where(eq(scannerDevices.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      const [updated] = await db
        .update(scannerDevices)
        .set({ isActive })
        .where(eq(scannerDevices.id, id))
        .returning({
          id: scannerDevices.id,
          deviceCode: scannerDevices.deviceCode,
          isActive: scannerDevices.isActive,
        });
      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'SCANNER_DEVICE_UPDATED',
        entityType: 'scanner_device',
        entityId: id,
        details: { isActive },
      });
      res.json({ device: updated });
    } catch (error) {
      console.error('Failed to update scanner device:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.delete(
  '/api/scanner-devices/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid device ID' });
      return;
    }
    try {
      const [deleted] = await db
        .delete(scannerDevices)
        .where(eq(scannerDevices.id, id))
        .returning({ id: scannerDevices.id, deviceCode: scannerDevices.deviceCode });
      if (!deleted) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'SCANNER_DEVICE_DELETED',
        entityType: 'scanner_device',
        entityId: id,
        details: { deviceCode: deleted.deviceCode },
      });
      res.json({ deleted: true });
    } catch (error) {
      console.error('Failed to delete scanner device:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Employees CRUD ---
app.get(
  '/api/employees',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    try {
      const search = String(req.query['search'] ?? '').trim();
      const outletFilterParam = req.query['outletId'] ? Number(req.query['outletId']) : null;
      const statusParam = String(req.query['status'] ?? '').trim();

      const conditions = [];
      if (outletFilterParam && Number.isInteger(outletFilterParam)) {
        conditions.push(eq(employees.outletId, outletFilterParam));
      }
      if (statusParam) {
        conditions.push(eq(employees.employmentStatus, statusParam));
      }
      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          or(
            ilike(employees.fullName, pattern),
            ilike(employees.employeeCode, pattern),
            ilike(employees.email, pattern),
            ilike(employees.position, pattern),
          ),
        );
      }

      const rows = await db
        .select({
          id: employees.id,
          employeeCode: employees.employeeCode,
          fullName: employees.fullName,
          email: employees.email,
          phone: employees.phone,
          position: employees.position,
          department: employees.department,
          role: employees.role,
          outletId: employees.outletId,
          outletName: outlets.name,
          shiftId: employees.shiftId,
          shiftName: shifts.name,
          shiftStart: shifts.startTime,
          shiftEnd: shifts.endTime,
          employmentStatus: employees.employmentStatus,
          hireDate: employees.hireDate,
          createdAt: employees.createdAt,
        })
        .from(employees)
        .leftJoin(outlets, eq(employees.outletId, outlets.id))
        .leftJoin(shifts, eq(employees.shiftId, shifts.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(employees.fullName);

      res.json({
        employees: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      });
    } catch (error) {
      console.error('Failed to fetch employees:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.post(
  '/api/employees',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = employeeCreateSchema.extend({ password: z.string().min(8).max(72) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid employee fields', details: parsed.error.flatten() });
      return;
    }
    const actor = req.employee!;

    let authUid: string;
    try {
      authUid = await createAuthUser(parsed.data.email, parsed.data.password);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Could not create login.' });
      return;
    }

    try {
      const [created] = await db
        .insert(employees)
        .values({
          authUid,
          employeeCode: parsed.data.employeeCode.toUpperCase(),
          fullName: parsed.data.fullName,
          email: parsed.data.email,
          phone: parsed.data.phone ?? null,
          position: parsed.data.position,
          department: parsed.data.department,
          role: parsed.data.role,
          outletId: parsed.data.outletId ?? null,
          shiftId: parsed.data.shiftId ?? null,
          employmentStatus: parsed.data.employmentStatus,
          hireDate: parsed.data.hireDate,
        })
        .returning();

      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'EMPLOYEE_CREATED',
        entityType: 'employee',
        entityId: created.id,
        details: { employeeCode: created.employeeCode, role: created.role },
      });

      res.status(201).json({ employee: created });
    } catch (error) {
      const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        await deleteAuthUser(authUid).catch(console.error);
        res.status(409).json({ error: 'Employee ID or email address already exists.' });
        return;
      }
      await deleteAuthUser(authUid).catch(console.error);
      console.error('Failed to create employee:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.patch(
  '/api/employees/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid employee ID' });
      return;
    }
    const parsed = employeeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid employee update', details: parsed.error.flatten() });
      return;
    }
    const actor = req.employee!;
    try {
      const [target] = await db
        .select({ id: employees.id, role: employees.role, authUid: employees.authUid, email: employees.email })
        .from(employees)
        .where(eq(employees.id, id))
        .limit(1);
      if (!target) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }
      if (actor.id === id && parsed.data.role !== undefined && parsed.data.role !== target.role) {
        res.status(403).json({ error: 'Forbidden: Users cannot modify their own role.' });
        return;
      }
      if (actor.id === id && parsed.data.employmentStatus === 'INACTIVE') {
        res.status(403).json({ error: 'You cannot deactivate your own account.' });
        return;
      }
      const { password, ...fields } = parsed.data;
      const newEmail = fields.email !== target.email ? fields.email : undefined;
      let createdUid: string | undefined;
      if (!target.authUid && password) {
        createdUid = await createAuthUser(fields.email ?? target.email, password);
      }
      const updatePayload: Record<string, unknown> = {
        ...fields,
        ...(createdUid ? { authUid: createdUid } : {}),
        updatedAt: new Date(),
      };
      if (typeof parsed.data.employeeCode === 'string') {
        updatePayload['employeeCode'] = parsed.data.employeeCode.toUpperCase();
      }
      const [updated] = await db
        .update(employees)
        .set(updatePayload)
        .where(eq(employees.id, id))
        .returning()
        .catch(async (error: unknown) => {
          if (createdUid) await deleteAuthUser(createdUid).catch(console.error);
          throw error;
        });
      if (target.authUid && (password || newEmail)) {
        try {
          await updateAuthUser(target.authUid, { password, email: newEmail });
        } catch (error) {
          // Email login gagal diubah: kembalikan email di database
          if (newEmail) await db.update(employees).set({ email: target.email }).where(eq(employees.id, id));
          throw error;
        }
      }
      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'EMPLOYEE_UPDATED',
        entityType: 'employee',
        entityId: id,
        details: { updatedFields: Object.keys(parsed.data) },
      });
      res.json({ employee: updated });
    } catch (error) {
      const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        res.status(409).json({ error: 'Employee ID or email already exists.' });
        return;
      }
      console.error('Failed to update employee:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.delete(
  '/api/employees/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid employee ID' });
      return;
    }
    if (id === req.employee!.id) {
      res.status(400).json({ error: 'You cannot delete your own active administrator profile.' });
      return;
    }
    try {
      // Hapus akun login dulu; kalau gagal, data karyawan tetap ada
      const [existing] = await db.select({ authUid: employees.authUid }).from(employees).where(eq(employees.id, id)).limit(1);
      if (existing?.authUid) await deleteAuthUser(existing.authUid);
      const [deleted] = await db
        .delete(employees)
        .where(eq(employees.id, id))
        .returning({ id: employees.id, employeeCode: employees.employeeCode });
      if (!deleted) {
        res.status(404).json({ error: 'Employee not found' });
        return;
      }
      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'EMPLOYEE_DELETED',
        entityType: 'employee',
        entityId: id,
        details: { employeeCode: deleted.employeeCode },
      });
      res.json({ deleted: true });
    } catch (error) {
      console.error('Failed to delete employee:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Outlets CRUD ---
app.get('/api/outlets', requireAuth, attachEmployee, async (req: AuthRequest, res) => {
  try {
    const emp = req.employee!;
    if (emp.role !== 'ADMIN' && !emp.outletId) {
      res.json({ outlets: [] });
      return;
    }
    const rows = await db
      .select()
      .from(outlets)
      .where(emp.role !== 'ADMIN' ? eq(outlets.id, emp.outletId!) : undefined)
      .orderBy(outlets.name);
    res.json({ outlets: rows });
  } catch (error) {
    console.error('Failed to fetch outlets:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

app.post(
  '/api/outlets',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = outletSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid outlet details', details: parsed.error.flatten() });
      return;
    }
    try {
      const [created] = await db
        .insert(outlets)
        .values({ ...parsed.data, code: parsed.data.code.toUpperCase() })
        .returning();
      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'OUTLET_CREATED',
        entityType: 'outlet',
        entityId: created.id,
        details: { code: created.code, name: created.name },
      });
      res.status(201).json({ outlet: created });
    } catch (error) {
      const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        res.status(409).json({ error: 'Outlet code already exists.' });
        return;
      }
      console.error('Failed to create outlet:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.patch(
  '/api/outlets/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid outlet ID' });
      return;
    }
    const parsed = outletSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid outlet update', details: parsed.error.flatten() });
      return;
    }
    try {
      const [updated] = await db
        .update(outlets)
        .set({
          ...parsed.data,
          ...(parsed.data.code ? { code: parsed.data.code.toUpperCase() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(outlets.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Outlet not found' });
        return;
      }
      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'OUTLET_UPDATED',
        entityType: 'outlet',
        entityId: id,
        details: { updatedFields: Object.keys(parsed.data) },
      });
      res.json({ outlet: updated });
    } catch (error) {
      console.error('Failed to update outlet:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.delete(
  '/api/outlets/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid outlet ID' });
      return;
    }
    try {
      const [deleted] = await db
        .delete(outlets)
        .where(eq(outlets.id, id))
        .returning({ id: outlets.id, code: outlets.code });
      if (!deleted) {
        res.status(404).json({ error: 'Outlet not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23503') {
        res.status(409).json({
          error: 'Cannot delete outlet with existing attendance records. Mark it inactive instead.',
        });
        return;
      }
      console.error('Failed to delete outlet:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Shifts CRUD ---
app.get('/api/shifts', requireAuth, attachEmployee, async (_req, res) => {
  try {
    const rows = await db.select().from(shifts).orderBy(shifts.startTime);
    res.json({ shifts: rows });
  } catch (error) {
    console.error('Failed to fetch shifts:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

app.post(
  '/api/shifts',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = shiftSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shift data', details: parsed.error.flatten() });
      return;
    }
    try {
      const [created] = await db
        .insert(shifts)
        .values({ ...parsed.data, code: parsed.data.code.toUpperCase() })
        .returning();
      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'SHIFT_CREATED',
        entityType: 'shift',
        entityId: created.id,
        details: { code: created.code, name: created.name },
      });
      res.status(201).json({ shift: created });
    } catch (error) {
      const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === '23505') {
        res.status(409).json({ error: 'Shift code already exists.' });
        return;
      }
      console.error('Failed to create shift:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.patch(
  '/api/shifts/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid shift ID' });
      return;
    }
    const parsed = shiftSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shift update', details: parsed.error.flatten() });
      return;
    }
    try {
      const [updated] = await db
        .update(shifts)
        .set({
          ...parsed.data,
          ...(parsed.data.code ? { code: parsed.data.code.toUpperCase() } : {}),
        })
        .where(eq(shifts.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Shift not found' });
        return;
      }
      res.json({ shift: updated });
    } catch (error) {
      console.error('Failed to update shift:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.delete(
  '/api/shifts/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid shift ID' });
      return;
    }
    try {
      const [deleted] = await db
        .delete(shifts)
        .where(eq(shifts.id, id))
        .returning({ id: shifts.id });
      if (!deleted) {
        res.status(404).json({ error: 'Shift not found' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Failed to delete shift:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Shift Planner (Weekly Roster & Employee Schedule) ---
const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

const upsertShiftAssignmentSchema = z
  .object({
    employeeId: z.number().int().positive(),
    workDate: dateOnlySchema,
    assignmentType: z.enum(['SHIFT', 'OFF']),
    shiftId: z.number().int().positive().nullable().optional(),
    notes: z.string().max(240).nullable().optional(),
  })
  .refine(
    (data) => data.assignmentType === 'OFF' || (typeof data.shiftId === 'number' && data.shiftId > 0),
    { message: 'Please select a shift or choose Day Off.', path: ['shiftId'] },
  );

const copyWeekSchema = z.object({
  sourceStart: dateOnlySchema,
  targetStart: dateOnlySchema,
  outletId: z.number().int().positive(),
});

const fillDefaultsSchema = z.object({
  start: dateOnlySchema,
  outletId: z.number().int().positive(),
});

function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatYmdUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const dt = parseYmdUtc(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatYmdUtc(dt);
}

function diffDaysYmd(start: string, end: string): number {
  return Math.round((parseYmdUtc(end).getTime() - parseYmdUtc(start).getTime()) / 86_400_000);
}

app.get(
  '/api/shift-assignments',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const startParam = String(req.query['start'] ?? '');
    const endParam = String(req.query['end'] ?? '');
    if (!dateOnlySchema.safeParse(startParam).success || !dateOnlySchema.safeParse(endParam).success) {
      res.status(400).json({ error: 'Valid start and end dates (YYYY-MM-DD) are required.' });
      return;
    }
    const span = diffDaysYmd(startParam, endParam);
    if (span < 0 || span > 62) {
      res.status(400).json({ error: 'Date range must be between 0 and 62 days.' });
      return;
    }

    const rawOutletId = req.query['outletId'] ? Number(req.query['outletId']) : null;
    if (rawOutletId !== null && (!Number.isInteger(rawOutletId) || rawOutletId <= 0)) {
      res.status(400).json({ error: 'Invalid outlet ID.' });
      return;
    }

    const scopedOutletId = rawOutletId;

    try {
      const empConditions = [
        inArray(employees.employmentStatus, ['ACTIVE', 'PROBATION', 'ON_LEAVE']),
      ];
      if (scopedOutletId) {
        empConditions.push(eq(employees.outletId, scopedOutletId));
      }

      const staffRows = await db
        .select({
          id: employees.id,
          employeeCode: employees.employeeCode,
          fullName: employees.fullName,
          position: employees.position,
          department: employees.department,
          outletId: employees.outletId,
          outletName: outlets.name,
          defaultShiftId: employees.shiftId,
          defaultShiftName: shifts.name,
          employmentStatus: employees.employmentStatus,
        })
        .from(employees)
        .leftJoin(outlets, eq(employees.outletId, outlets.id))
        .leftJoin(shifts, eq(employees.shiftId, shifts.id))
        .where(and(...empConditions))
        .orderBy(employees.fullName);

      const assignConditions = [
        gte(shiftAssignments.workDate, startParam),
        lte(shiftAssignments.workDate, endParam),
      ];
      if (scopedOutletId) {
        assignConditions.push(eq(shiftAssignments.outletId, scopedOutletId));
      }

      const assignmentRows = await db
        .select({
          id: shiftAssignments.id,
          employeeId: shiftAssignments.employeeId,
          outletId: shiftAssignments.outletId,
          outletName: outlets.name,
          shiftId: shiftAssignments.shiftId,
          shiftCode: shifts.code,
          shiftName: shifts.name,
          shiftStart: shifts.startTime,
          shiftEnd: shifts.endTime,
          isOvernight: shifts.isOvernight,
          workDate: shiftAssignments.workDate,
          assignmentType: shiftAssignments.assignmentType,
          notes: shiftAssignments.notes,
          updatedAt: shiftAssignments.updatedAt,
        })
        .from(shiftAssignments)
        .leftJoin(outlets, eq(shiftAssignments.outletId, outlets.id))
        .leftJoin(shifts, eq(shiftAssignments.shiftId, shifts.id))
        .where(and(...assignConditions));

      res.json({
        employees: staffRows,
        assignments: assignmentRows.map((a) => ({
          ...a,
          outletName: a.outletName ?? undefined,
          updatedAt: a.updatedAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error('Failed to fetch shift assignments:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.get('/api/my-schedule', requireAuth, attachEmployee, async (req: AuthRequest, res) => {
  const startParam = String(req.query['start'] ?? '');
  const endParam = String(req.query['end'] ?? '');
  if (!dateOnlySchema.safeParse(startParam).success || !dateOnlySchema.safeParse(endParam).success) {
    res.status(400).json({ error: 'Valid start and end dates (YYYY-MM-DD) are required.' });
    return;
  }
  const span = diffDaysYmd(startParam, endParam);
  if (span < 0 || span > 62) {
    res.status(400).json({ error: 'Date range must be between 0 and 62 days.' });
    return;
  }

  try {
    const rows = await db
      .select({
        id: shiftAssignments.id,
        employeeId: shiftAssignments.employeeId,
        outletId: shiftAssignments.outletId,
        outletName: outlets.name,
        shiftId: shiftAssignments.shiftId,
        shiftCode: shifts.code,
        shiftName: shifts.name,
        shiftStart: shifts.startTime,
        shiftEnd: shifts.endTime,
        isOvernight: shifts.isOvernight,
        workDate: shiftAssignments.workDate,
        assignmentType: shiftAssignments.assignmentType,
        notes: shiftAssignments.notes,
        updatedAt: shiftAssignments.updatedAt,
      })
      .from(shiftAssignments)
      .leftJoin(outlets, eq(shiftAssignments.outletId, outlets.id))
      .leftJoin(shifts, eq(shiftAssignments.shiftId, shifts.id))
      .where(
        and(
          eq(shiftAssignments.employeeId, req.employee!.id),
          gte(shiftAssignments.workDate, startParam),
          lte(shiftAssignments.workDate, endParam),
        ),
      );

    res.json({
      assignments: rows.map((a) => ({
        ...a,
        outletName: a.outletName ?? undefined,
        updatedAt: a.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to fetch personal schedule:', error);
    res.status(500).json({ error: 'Database query failed. Please try again later.' });
  }
});

app.put(
  '/api/shift-assignments',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = upsertShiftAssignmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shift assignment.', details: parsed.error.flatten() });
      return;
    }

    const actor = req.employee!;

    try {
      const [targetEmp] = await db
        .select({
          id: employees.id,
          fullName: employees.fullName,
          outletId: employees.outletId,
          employmentStatus: employees.employmentStatus,
        })
        .from(employees)
        .where(eq(employees.id, parsed.data.employeeId))
        .limit(1);

      if (!targetEmp) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      if (!targetEmp.outletId) {
        res.status(400).json({ error: 'Assign an outlet to this employee before scheduling shifts.' });
        return;
      }

      const nextShiftId = parsed.data.assignmentType === 'OFF' ? null : parsed.data.shiftId!;
      if (nextShiftId !== null) {
        const [shiftRow] = await db
          .select({ id: shifts.id, isActive: shifts.isActive })
          .from(shifts)
          .where(eq(shifts.id, nextShiftId))
          .limit(1);
        if (!shiftRow || !shiftRow.isActive) {
          res.status(400).json({ error: 'Selected shift does not exist or is inactive.' });
          return;
        }
      }

      const now = new Date();
      const [saved] = await db
        .insert(shiftAssignments)
        .values({
          employeeId: targetEmp.id,
          outletId: targetEmp.outletId,
          shiftId: nextShiftId,
          workDate: parsed.data.workDate,
          assignmentType: parsed.data.assignmentType,
          notes: parsed.data.notes?.trim() || null,
          createdBy: actor.id,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [shiftAssignments.employeeId, shiftAssignments.workDate],
          set: {
            outletId: targetEmp.outletId,
            shiftId: nextShiftId,
            assignmentType: parsed.data.assignmentType,
            notes: parsed.data.notes?.trim() || null,
            createdBy: actor.id,
            updatedAt: now,
          },
        })
        .returning();

      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'SHIFT_ASSIGNED',
        entityType: 'shift_assignment',
        entityId: saved.id,
        details: {
          employeeName: targetEmp.fullName,
          workDate: saved.workDate,
          assignmentType: saved.assignmentType,
          shiftId: saved.shiftId,
        },
      });

      res.json({ assignment: saved });
    } catch (error) {
      console.error('Failed to save shift assignment:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.delete(
  '/api/shift-assignments/:id',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid shift assignment ID.' });
      return;
    }

    const actor = req.employee!;
    try {
      const [existing] = await db
        .select()
        .from(shiftAssignments)
        .where(eq(shiftAssignments.id, id))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Shift assignment not found.' });
        return;
      }

      await db.delete(shiftAssignments).where(eq(shiftAssignments.id, id));
      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'SHIFT_ASSIGNMENT_DELETED',
        entityType: 'shift_assignment',
        entityId: id,
        details: { employeeId: existing.employeeId, workDate: existing.workDate },
      });

      res.json({ deleted: true });
    } catch (error) {
      console.error('Failed to delete shift assignment:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.post(
  '/api/shift-assignments/copy-week',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = copyWeekSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid copy-week request.', details: parsed.error.flatten() });
      return;
    }

    const actor = req.employee!;

    const sourceEnd = addDaysYmd(parsed.data.sourceStart, 6);
    const shiftDays = diffDaysYmd(parsed.data.sourceStart, parsed.data.targetStart);

    try {
      const sourceRows = await db
        .select({
          employeeId: shiftAssignments.employeeId,
          outletId: shiftAssignments.outletId,
          shiftId: shiftAssignments.shiftId,
          workDate: shiftAssignments.workDate,
          assignmentType: shiftAssignments.assignmentType,
          notes: shiftAssignments.notes,
        })
        .from(shiftAssignments)
        .innerJoin(employees, eq(shiftAssignments.employeeId, employees.id))
        .where(
          and(
            eq(shiftAssignments.outletId, parsed.data.outletId),
            gte(shiftAssignments.workDate, parsed.data.sourceStart),
            lte(shiftAssignments.workDate, sourceEnd),
            inArray(employees.employmentStatus, ['ACTIVE', 'PROBATION', 'ON_LEAVE']),
          ),
        );

      if (sourceRows.length === 0) {
        res.status(400).json({ error: 'No schedule entries found in the previous week to copy.' });
        return;
      }

      const now = new Date();
      let copiedCount = 0;

      await db.transaction(async (tx) => {
        for (const row of sourceRows) {
          const targetDate = addDaysYmd(row.workDate, shiftDays);
          await tx
            .insert(shiftAssignments)
            .values({
              employeeId: row.employeeId,
              outletId: row.outletId,
              shiftId: row.shiftId,
              workDate: targetDate,
              assignmentType: row.assignmentType,
              notes: row.notes,
              createdBy: actor.id,
              createdAt: now,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [shiftAssignments.employeeId, shiftAssignments.workDate],
              set: {
                outletId: row.outletId,
                shiftId: row.shiftId,
                assignmentType: row.assignmentType,
                notes: row.notes,
                createdBy: actor.id,
                updatedAt: now,
              },
            });
          copiedCount++;
        }
      });

      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'SHIFT_WEEK_COPIED',
        entityType: 'shift_assignment',
        entityId: parsed.data.outletId,
        details: {
          sourceStart: parsed.data.sourceStart,
          targetStart: parsed.data.targetStart,
          copiedCount,
        },
      });

      res.json({ copiedCount });
    } catch (error) {
      console.error('Failed to copy weekly schedule:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.post(
  '/api/shift-assignments/fill-defaults',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = fillDefaultsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fill-defaults request.', details: parsed.error.flatten() });
      return;
    }

    const actor = req.employee!;

    const weekDates = Array.from({ length: 7 }, (_, i) => addDaysYmd(parsed.data.start, i));

    try {
      const staff = await db
        .select({
          id: employees.id,
          outletId: employees.outletId,
          shiftId: employees.shiftId,
        })
        .from(employees)
        .where(
          and(
            eq(employees.outletId, parsed.data.outletId),
            inArray(employees.employmentStatus, ['ACTIVE', 'PROBATION']),
          ),
        );

      const withDefaults = staff.filter((s) => s.shiftId !== null);
      if (withDefaults.length === 0) {
        res.status(400).json({ error: 'No active staff at this outlet have a default shift set.' });
        return;
      }

      const now = new Date();
      let createdCount = 0;

      await db.transaction(async (tx) => {
        for (const s of withDefaults) {
          for (const workDate of weekDates) {
            const inserted = await tx
              .insert(shiftAssignments)
              .values({
                employeeId: s.id,
                outletId: parsed.data.outletId,
                shiftId: s.shiftId,
                workDate,
                assignmentType: 'SHIFT',
                createdBy: actor.id,
                createdAt: now,
                updatedAt: now,
              })
              .onConflictDoNothing({
                target: [shiftAssignments.employeeId, shiftAssignments.workDate],
              })
              .returning({ id: shiftAssignments.id });
            createdCount += inserted.length;
          }
        }
      });

      await writeAuditLog({
        actorEmployeeId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'SHIFT_WEEK_FILLED',
        entityType: 'shift_assignment',
        entityId: parsed.data.outletId,
        details: { start: parsed.data.start, createdCount },
      });

      res.json({ createdCount });
    } catch (error) {
      console.error('Failed to fill default shifts:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Attendance Records & Corrections ---
app.get(
  '/api/attendance',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    try {
      const dateParam = String(req.query['date'] ?? '').trim();
      const outletParam = req.query['outletId'] ? Number(req.query['outletId']) : null;
      const statusParam = String(req.query['status'] ?? '').trim();
      const searchParam = String(req.query['search'] ?? '').trim();

      const conditions = [];
      if (dateParam) {
        conditions.push(eq(attendanceRecords.workDate, dateParam));
      }
      if (outletParam && Number.isInteger(outletParam)) {
        conditions.push(eq(attendanceRecords.outletId, outletParam));
      }
      if (statusParam) {
        conditions.push(eq(attendanceRecords.status, statusParam));
      }
      if (searchParam) {
        const pattern = `%${searchParam}%`;
        conditions.push(
          or(
            ilike(employees.fullName, pattern),
            ilike(employees.employeeCode, pattern),
            ilike(employees.position, pattern),
          ),
        );
      }

      const rows = await db
        .select({
          id: attendanceRecords.id,
          workDate: attendanceRecords.workDate,
          checkInAt: attendanceRecords.checkInAt,
          checkOutAt: attendanceRecords.checkOutAt,
          checkInDistanceMeters: attendanceRecords.checkInDistanceMeters,
          checkOutDistanceMeters: attendanceRecords.checkOutDistanceMeters,
          status: attendanceRecords.status,
          lateMinutes: attendanceRecords.lateMinutes,
          earlyDepartureMinutes: attendanceRecords.earlyDepartureMinutes,
          workMinutes: attendanceRecords.workMinutes,
          notes: attendanceRecords.notes,
          employeeId: employees.id,
          employeeCode: employees.employeeCode,
          employeeName: employees.fullName,
          position: employees.position,
          department: employees.department,
          outletId: outlets.id,
          outletName: outlets.name,
          shiftName: shifts.name,
          shiftStart: shifts.startTime,
          shiftEnd: shifts.endTime,
        })
        .from(attendanceRecords)
        .innerJoin(employees, eq(attendanceRecords.employeeId, employees.id))
        .innerJoin(outlets, eq(attendanceRecords.outletId, outlets.id))
        .leftJoin(shifts, eq(attendanceRecords.shiftId, shifts.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(attendanceRecords.checkInAt))
        .limit(200);

      res.json({
        records: rows.map((r) => ({
          ...r,
          checkInAt: r.checkInAt.toISOString(),
          checkOutAt: r.checkOutAt ? r.checkOutAt.toISOString() : null,
        })),
      });
    } catch (error) {
      console.error('Failed to fetch attendance records:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.patch(
  '/api/attendance/:id/correct',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid record ID' });
      return;
    }
    const parsed = attendanceCorrectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid correction payload', details: parsed.error.flatten() });
      return;
    }
    try {
      const [existing] = await db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Attendance record not found' });
        return;
      }

      const nextCheckIn = parsed.data.checkInAt
        ? new Date(parsed.data.checkInAt)
        : existing.checkInAt;
      const nextCheckOut =
        parsed.data.checkOutAt === undefined
          ? existing.checkOutAt
          : parsed.data.checkOutAt === null
            ? null
            : new Date(parsed.data.checkOutAt);

      if (Number.isNaN(nextCheckIn.getTime())) {
        res.status(400).json({ error: 'Invalid check-in timestamp' });
        return;
      }
      if (nextCheckOut && Number.isNaN(nextCheckOut.getTime())) {
        res.status(400).json({ error: 'Invalid check-out timestamp' });
        return;
      }
      if (nextCheckOut && nextCheckOut.getTime() < nextCheckIn.getTime()) {
        res.status(400).json({ error: 'Check-out time cannot be earlier than check-in time.' });
        return;
      }

      const workMinutes = nextCheckOut
        ? Math.round((nextCheckOut.getTime() - nextCheckIn.getTime()) / 60000)
        : null;

      const [updated] = await db
        .update(attendanceRecords)
        .set({
          status: parsed.data.status,
          checkInAt: nextCheckIn,
          checkOutAt: nextCheckOut,
          lateMinutes: parsed.data.lateMinutes ?? existing.lateMinutes,
          workMinutes,
          notes: parsed.data.notes,
          correctedBy: req.employee!.id,
          correctedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(attendanceRecords.id, id))
        .returning();

      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'ATTENDANCE_CORRECTED',
        entityType: 'attendance_record',
        entityId: id,
        details: {
          previousStatus: existing.status,
          nextStatus: parsed.data.status,
          notes: parsed.data.notes,
        },
      });

      res.json({
        record: {
          ...updated,
          checkInAt: updated.checkInAt.toISOString(),
          checkOutAt: updated.checkOutAt ? updated.checkOutAt.toISOString() : null,
        },
      });
    } catch (error) {
      console.error('Failed to correct attendance record:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Scan Events Log ---
app.get(
  '/api/attendance-events',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (_req: AuthRequest, res) => {
    try {
      const rows = await db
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
          outletName: outlets.name,
        })
        .from(attendanceEvents)
        .leftJoin(employees, eq(attendanceEvents.employeeId, employees.id))
        .leftJoin(outlets, eq(attendanceEvents.outletId, outlets.id))
        .orderBy(desc(attendanceEvents.createdAt))
        .limit(60);

      res.json({
        events: rows.map((ev) => ({ ...ev, createdAt: ev.createdAt.toISOString() })),
      });
    } catch (error) {
      console.error('Failed to load attendance events:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Reports & CSV Export ---
app.get(
  '/api/reports',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    try {
      const rangeRaw = String(req.query['range'] ?? 'daily');
      const range =
        rangeRaw === 'weekly' || rangeRaw === 'monthly' ? rangeRaw : 'daily';
      const defaultDate = getLocalDateAndMinutes(new Date(), 'Asia/Jakarta').workDate;
      const dateParam = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query['date'] ?? ''))
        ? String(req.query['date'])
        : defaultDate;
      const outletId = req.query['outletId'] ? Number(req.query['outletId']) : null;

      const data = await getReportsData({
        range,
        date: dateParam,
        outletId: outletId && Number.isInteger(outletId) ? outletId : null,
        role: req.employee!.role,
        userOutletId: req.employee!.outletId,
      });
      res.json(data);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load reports';
      res.status(500).json({ error: msg });
    }
  },
);

app.get(
  '/api/reports/export',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    try {
      const rangeRaw = String(req.query['range'] ?? 'daily');
      const range =
        rangeRaw === 'weekly' || rangeRaw === 'monthly' ? rangeRaw : 'daily';
      const defaultDate = getLocalDateAndMinutes(new Date(), 'Asia/Jakarta').workDate;
      const dateParam = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query['date'] ?? ''))
        ? String(req.query['date'])
        : defaultDate;
      const outletId = req.query['outletId'] ? Number(req.query['outletId']) : null;

      const data = await getReportsData({
        range,
        date: dateParam,
        outletId: outletId && Number.isInteger(outletId) ? outletId : null,
        role: req.employee!.role,
        userOutletId: req.employee!.outletId,
      });

      const header = [
        'Date',
        'Employee ID',
        'Full Name',
        'Position',
        'Department',
        'Outlet',
        'Shift',
        'Check-In',
        'Check-Out',
        'Late (min)',
        'Early Departure (min)',
        'Work Hours',
        'Status',
      ];

      const lines = [
        header.map(sanitizeCsvCell).join(','),
        ...data.records.map((r) =>
          [
            r.workDate,
            r.employeeCode,
            r.employeeName,
            r.position,
            r.department,
            r.outletName,
            r.shiftName ?? '-',
            r.checkInAt,
            r.checkOutAt ?? '-',
            r.lateMinutes,
            r.earlyDepartureMinutes,
            r.workMinutes != null ? (r.workMinutes / 60).toFixed(2) : '-',
            r.status,
          ]
            .map(sanitizeCsvCell)
            .join(','),
        ),
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="bonmanche-attendance-${range}-${dateParam}.csv"`,
      );
      res.send(lines.join('\r\n'));
    } catch (error) {
      console.error('Failed to export CSV:', error);
      res.status(500).json({ error: 'Failed to export attendance report.' });
    }
  },
);

// --- System Settings & Audit Logs ---
app.get(
  '/api/settings',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (_req, res) => {
    try {
      const settings = await getOrCreateSettings();
      res.json({ settings });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load settings';
      res.status(500).json({ error: msg });
    }
  },
);

app.patch(
  '/api/settings',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings values', details: parsed.error.flatten() });
      return;
    }
    try {
      await getOrCreateSettings();
      const [updated] = await db
        .update(systemSettings)
        .set({
          ...parsed.data,
          updatedBy: req.employee!.id,
          updatedAt: new Date(),
        })
        .where(eq(systemSettings.key, 'attendance_config'))
        .returning();

      await writeAuditLog({
        actorEmployeeId: req.employee!.id,
        actorEmail: req.employee!.email,
        actorRole: req.employee!.role,
        action: 'SETTINGS_UPDATED',
        entityType: 'system_settings',
        entityId: updated.id,
        details: parsed.data,
      });

      res.json({ settings: updated });
    } catch (error) {
      console.error('Failed to update settings:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

app.get(
  '/api/audit-logs',
  requireAuth,
  attachEmployee,
  requireRoles(['ADMIN']),
  async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);
      res.json({
        logs: rows.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
      });
    } catch (error) {
      console.error('Failed to load audit logs:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  },
);

// --- Safe JSON Error Handler (no stack traces leaked) ---
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  },
);

// --- Serve Vite in Dev / Static dist in Production ---
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (isProd && !isQrSecretConfigured()) {
    console.error(
      '[BONMANCHE] Missing or weak QR_SIGNING_SECRET in production. Set a 32+ character secret before starting.',
    );
    process.exit(1);
  }

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`BONMANCHE server listening on http://0.0.0.0:${port}`);
  });
}

// Di Vercel, app dipakai sebagai function dan file statis dilayani oleh Vercel
if (process.env['VERCEL']) {
  if (!isQrSecretConfigured()) throw new Error('QR_SIGNING_SECRET is missing or too short.');
} else {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
