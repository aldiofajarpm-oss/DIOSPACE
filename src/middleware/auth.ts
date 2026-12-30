import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { getUserFromToken } from '../lib/supabase-admin.ts';
import { db } from '../db/index.ts';
import { employees, scannerDevices } from '../db/schema.ts';

export type UserRole = 'ADMIN' | 'EMPLOYEE';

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
  shiftId: number | null;
  employmentStatus: string;
  hireDate: string;
}

export interface ScannerDeviceProfile {
  id: number;
  deviceCode: string;
  name: string;
  outletId: number;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: { uid: string; email?: string; name?: string };
  employee?: EmployeeProfile;
  scannerDevice?: ScannerDeviceProfile;
}

export function hashSecret(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  try {
    req.user = await getUserFromToken(token);
    next();
  } catch (error) {
    console.error('Error verifying Supabase access token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const requireScannerOrAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const scannerKeyHeader = req.headers['x-scanner-key'];
  if (typeof scannerKeyHeader === 'string' && scannerKeyHeader.trim().length > 0) {
    try {
      const keyHash = hashSecret(scannerKeyHeader.trim());
      const [device] = await db
        .select({
          id: scannerDevices.id,
          deviceCode: scannerDevices.deviceCode,
          name: scannerDevices.name,
          outletId: scannerDevices.outletId,
          isActive: scannerDevices.isActive,
        })
        .from(scannerDevices)
        .where(eq(scannerDevices.tokenHash, keyHash))
        .limit(1);

      if (!device || !device.isActive) {
        res.status(401).json({ error: 'Unauthorized: Invalid or inactive scanner device key' });
        return;
      }

      req.scannerDevice = device;
      next();
      return;
    } catch (error) {
      console.error('Scanner device authentication failed:', error);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
      return;
    }
  }

  await requireAuth(req, res, next);
};

export function requireRoles(allowed: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const employee = req.employee;
    if (!employee) {
      res.status(403).json({ error: 'Forbidden: Employee profile required' });
      return;
    }
    if (!allowed.includes(employee.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient role permissions' });
      return;
    }
    next();
  };
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${trimmed.replace(/"/g, '""')}"`;
}

export { employees };
