export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type EmploymentStatus = 'ACTIVE' | 'PROBATION' | 'ON_LEAVE' | 'INACTIVE';

export interface EmployeeProfile {
  id: number;
  employeeCode: string;
  authUid: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  position: string;
  department: string;
  role: UserRole;
  outletId: number | null;
  outletName: string | null;
  outletCode: string | null;
  outletCity: string | null;
  shiftId: number | null;
  shiftName: string | null;
  shiftStart: string | null;
  shiftEnd: string | null;
  employmentStatus: EmploymentStatus;
  hireDate: string;
}

export interface EmployeeRow {
  id: number;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  position: string;
  department: string;
  role: UserRole;
  outletId: number | null;
  outletName: string | null;
  shiftId: number | null;
  shiftName: string | null;
  shiftStart: string | null;
  shiftEnd: string | null;
  employmentStatus: EmploymentStatus;
  hireDate: string;
  createdAt: string;
}

export interface Outlet {
  id: number;
  code: string;
  name: string;
  address: string;
  city: string;
  timezone: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  isActive: boolean;
}

export interface Shift {
  id: number;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  gracePeriodMinutes: number;
  earlyDepartureThresholdMinutes: number;
  isOvernight: boolean;
  isActive: boolean;
}

export interface ScannerDevice {
  id: number;
  deviceCode: string;
  name: string;
  outletId: number;
  outletName: string;
  isActive: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface AttendanceRecord {
  id: number;
  workDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInDistanceMeters: number | null;
  checkOutDistanceMeters: number | null;
  status: string;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  workMinutes: number | null;
  notes: string | null;
  employeeId?: number;
  employeeCode?: string;
  employeeName?: string;
  position?: string;
  department?: string;
  outletId?: number;
  outletName: string;
  shiftName: string | null;
  shiftStart?: string | null;
  shiftEnd?: string | null;
}

export interface AttendanceEvent {
  id: number;
  action: 'CHECK_IN' | 'CHECK_OUT' | 'REJECTED';
  result: 'SUCCESS' | 'FAILURE';
  reasonCode: string;
  message: string;
  distanceMeters: number | null;
  createdAt: string;
  employeeName: string | null;
  employeeCode: string | null;
  employeePosition?: string | null;
  outletName: string | null;
}

export interface SystemSettings {
  id: number;
  key: string;
  qrTtlSeconds: number;
  duplicateCooldownSeconds: number;
  defaultGeofenceMeters: number;
  defaultGracePeriodMinutes: number;
  enforceGeofence: boolean;
  enforceOutletMatch: boolean;
  allowMultipleCyclesPerDay: boolean;
}

export interface AuditLog {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  createdAt: string;
}

export interface ScanResult {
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

export interface ShiftAssignment {
  id: number;
  employeeId: number;
  outletId: number;
  outletName?: string;
  shiftId: number | null;
  shiftCode: string | null;
  shiftName: string | null;
  shiftStart: string | null;
  shiftEnd: string | null;
  isOvernight?: boolean;
  workDate: string;
  assignmentType: 'SHIFT' | 'OFF';
  notes: string | null;
  updatedAt: string;
}

export interface PlannerEmployee {
  id: number;
  employeeCode: string;
  fullName: string;
  position: string;
  department: string;
  outletId: number | null;
  outletName: string | null;
  defaultShiftId: number | null;
  defaultShiftName: string | null;
  employmentStatus: EmploymentStatus;
}

export type AppRoute =
  | 'dashboard'
  | 'my-dashboard'
  | 'my-card'
  | 'scanner'
  | 'employees'
  | 'attendance'
  | 'shift-planner'
  | 'shifts'
  | 'outlets'
  | 'reports'
  | 'settings';
