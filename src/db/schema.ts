import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const outlets = pgTable('outlets', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  address: text('address').notNull(),
  city: text('city').notNull(),
  timezone: text('timezone').notNull().default('Asia/Jakarta'),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  geofenceRadiusMeters: integer('geofence_radius_meters').notNull().default(100),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const shifts = pgTable('shifts', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  startTime: text('start_time').notNull(), // HH:MM (24h)
  endTime: text('end_time').notNull(), // HH:MM (24h)
  gracePeriodMinutes: integer('grace_period_minutes').notNull().default(10),
  earlyDepartureThresholdMinutes: integer('early_departure_threshold_minutes')
    .notNull()
    .default(15),
  isOvernight: boolean('is_overnight').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const employees = pgTable(
  'employees',
  {
    id: serial('id').primaryKey(),
    employeeCode: text('employee_code').notNull().unique(),
    authUid: text('auth_uid').unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone'),
    position: text('position').notNull(),
    department: text('department').notNull().default('Operations'),
    role: text('role').notNull().default('EMPLOYEE'), // ADMIN | EMPLOYEE
    outletId: integer('outlet_id').references(() => outlets.id, {
      onDelete: 'set null',
    }),
    shiftId: integer('shift_id').references(() => shifts.id, {
      onDelete: 'set null',
    }),
    employmentStatus: text('employment_status').notNull().default('ACTIVE'), // ACTIVE | PROBATION | ON_LEAVE | INACTIVE
    hireDate: text('hire_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_employees_outlet').on(table.outletId),
    index('idx_employees_role').on(table.role),
    index('idx_employees_status').on(table.employmentStatus),
  ],
);

export const scannerDevices = pgTable(
  'scanner_devices',
  {
    id: serial('id').primaryKey(),
    deviceCode: text('device_code').notNull().unique(),
    name: text('name').notNull(),
    outletId: integer('outlet_id')
      .references(() => outlets.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    registeredBy: integer('registered_by').references(() => employees.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_scanner_devices_outlet').on(table.outletId)],
);

export const qrTokens = pgTable(
  'qr_tokens',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    tokenRef: text('token_ref').notNull().unique(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    usedByDeviceId: integer('used_by_device_id').references(
      () => scannerDevices.id,
      { onDelete: 'set null' },
    ),
    usedByEmployeeId: integer('used_by_employee_id').references(
      () => employees.id,
      { onDelete: 'set null' },
    ),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_qr_tokens_employee_expires').on(table.employeeId, table.expiresAt),
  ],
);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    outletId: integer('outlet_id')
      .references(() => outlets.id, { onDelete: 'restrict' })
      .notNull(),
    shiftId: integer('shift_id').references(() => shifts.id, {
      onDelete: 'set null',
    }),
    workDate: text('work_date').notNull(), // YYYY-MM-DD
    checkInAt: timestamp('check_in_at', { withTimezone: true }).notNull(),
    checkOutAt: timestamp('check_out_at', { withTimezone: true }),
    checkInLat: doublePrecision('check_in_lat'),
    checkInLng: doublePrecision('check_in_lng'),
    checkOutLat: doublePrecision('check_out_lat'),
    checkOutLng: doublePrecision('check_out_lng'),
    checkInDistanceMeters: integer('check_in_distance_meters'),
    checkOutDistanceMeters: integer('check_out_distance_meters'),
    checkInDeviceId: integer('check_in_device_id').references(
      () => scannerDevices.id,
      { onDelete: 'set null' },
    ),
    checkOutDeviceId: integer('check_out_device_id').references(
      () => scannerDevices.id,
      { onDelete: 'set null' },
    ),
    status: text('status').notNull().default('PRESENT'), // PRESENT | LATE | EARLY_DEPARTURE | COMPLETED | CORRECTED
    lateMinutes: integer('late_minutes').notNull().default(0),
    earlyDepartureMinutes: integer('early_departure_minutes').notNull().default(0),
    workMinutes: integer('work_minutes'),
    notes: text('notes'),
    correctedBy: integer('corrected_by').references(() => employees.id, {
      onDelete: 'set null',
    }),
    correctedAt: timestamp('corrected_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_attendance_work_date').on(table.workDate),
    index('idx_attendance_employee_date').on(table.employeeId, table.workDate),
    index('idx_attendance_outlet_date').on(table.outletId, table.workDate),
  ],
);

export const attendanceEvents = pgTable(
  'attendance_events',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id').references(() => employees.id, {
      onDelete: 'set null',
    }),
    outletId: integer('outlet_id').references(() => outlets.id, {
      onDelete: 'set null',
    }),
    scannerDeviceId: integer('scanner_device_id').references(
      () => scannerDevices.id,
      { onDelete: 'set null' },
    ),
    attendanceRecordId: integer('attendance_record_id').references(
      () => attendanceRecords.id,
      { onDelete: 'set null' },
    ),
    action: text('action').notNull(), // CHECK_IN | CHECK_OUT | REJECTED
    result: text('result').notNull(), // SUCCESS | FAILURE
    reasonCode: text('reason_code').notNull(),
    message: text('message').notNull(),
    distanceMeters: integer('distance_meters'),
    recordedLat: doublePrecision('recorded_lat'),
    recordedLng: doublePrecision('recorded_lng'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_attendance_events_created').on(table.createdAt),
    index('idx_attendance_events_outlet').on(table.outletId),
  ],
);

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  qrTtlSeconds: integer('qr_ttl_seconds').notNull().default(30),
  duplicateCooldownSeconds: integer('duplicate_cooldown_seconds')
    .notNull()
    .default(20),
  defaultGeofenceMeters: integer('default_geofence_meters').notNull().default(100),
  defaultGracePeriodMinutes: integer('default_grace_period_minutes')
    .notNull()
    .default(10),
  enforceGeofence: boolean('enforce_geofence').notNull().default(true),
  enforceOutletMatch: boolean('enforce_outlet_match').notNull().default(true),
  allowMultipleCyclesPerDay: boolean('allow_multiple_cycles_per_day')
    .notNull()
    .default(true),
  updatedBy: integer('updated_by').references(() => employees.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorEmployeeId: integer('actor_employee_id').references(() => employees.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    details: text('details').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_audit_logs_created').on(table.createdAt)],
);

export const shiftAssignments = pgTable(
  'shift_assignments',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    outletId: integer('outlet_id')
      .references(() => outlets.id, { onDelete: 'cascade' })
      .notNull(),
    shiftId: integer('shift_id').references(() => shifts.id, {
      onDelete: 'set null',
    }),
    workDate: text('work_date').notNull(), // YYYY-MM-DD
    assignmentType: text('assignment_type').notNull().default('SHIFT'), // SHIFT | OFF
    notes: text('notes'),
    createdBy: integer('created_by').references(() => employees.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uniq_shift_assignment_emp_date').on(table.employeeId, table.workDate),
    index('idx_shift_assignments_outlet_date').on(table.outletId, table.workDate),
    index('idx_shift_assignments_date').on(table.workDate),
  ],
);

export const outletsRelations = relations(outlets, ({ many }) => ({
  employees: many(employees),
  scannerDevices: many(scannerDevices),
  attendanceRecords: many(attendanceRecords),
  shiftAssignments: many(shiftAssignments),
}));

export const shiftsRelations = relations(shifts, ({ many }) => ({
  employees: many(employees),
  attendanceRecords: many(attendanceRecords),
  shiftAssignments: many(shiftAssignments),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [employees.outletId],
    references: [outlets.id],
  }),
  shift: one(shifts, {
    fields: [employees.shiftId],
    references: [shifts.id],
  }),
  qrTokens: many(qrTokens),
  attendanceRecords: many(attendanceRecords),
  shiftAssignments: many(shiftAssignments),
}));

export const shiftAssignmentsRelations = relations(shiftAssignments, ({ one }) => ({
  employee: one(employees, {
    fields: [shiftAssignments.employeeId],
    references: [employees.id],
  }),
  outlet: one(outlets, {
    fields: [shiftAssignments.outletId],
    references: [outlets.id],
  }),
  shift: one(shifts, {
    fields: [shiftAssignments.shiftId],
    references: [shifts.id],
  }),
}));
