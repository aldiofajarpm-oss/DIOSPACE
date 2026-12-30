import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Clock, CreditCard, UserRound } from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type {
  AppRoute,
  AttendanceRecord,
  EmployeeProfile,
  ShiftAssignment,
} from '../types';
import {
  formatDate,
  formatDurationMinutes,
  formatRoleLabel,
  formatShortTime,
  formatStatusLabel,
  getStatusTextClass,
} from '../lib/format';
import { EmptyState, PageHeader } from './UiPrimitives';

function toYmdLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMondayYmd(date: Date): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay();
  copy.setDate(copy.getDate() + (day === 0 ? -6 : 1 - day));
  return toYmdLocal(copy);
}

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toYmdLocal(dt);
}

export function EmployeeDashboardView({
  employee,
  onNavigate,
  onProfileUpdated,
  onToast,
}: {
  employee: EmployeeProfile;
  onNavigate: (route: AppRoute) => void;
  onProfileUpdated: () => Promise<void>;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [schedule, setSchedule] = useState<ShiftAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [phoneInput, setPhoneInput] = useState(employee.phone ?? '');
  const [savingPhone, setSavingPhone] = useState(false);

  const todayYmd = useMemo(() => toYmdLocal(new Date()), []);
  const weekStart = useMemo(() => getMondayYmd(new Date()), []);
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);

  useEffect(() => {
    setPhoneInput(employee.phone ?? '');
  }, [employee.phone]);

  const loadPersonalData = useCallback(async () => {
    setLoading(true);
    try {
      const [attRes, schRes] = await Promise.all([
        authFetch('/api/my-attendance'),
        authFetch(`/api/my-schedule?start=${weekStart}&end=${weekEnd}`),
      ]);
      if (attRes.ok) {
        const attData = (await attRes.json()) as { records: AttendanceRecord[] };
        setRecords(attData.records ?? []);
      }
      if (schRes.ok) {
        const schData = (await schRes.json()) as { assignments: ShiftAssignment[] };
        setSchedule(schData.assignments ?? []);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, [weekStart, weekEnd, onToast]);

  useEffect(() => {
    void loadPersonalData();
  }, [loadPersonalData]);

  const todayRecord = useMemo(
    () => records.find((r) => r.workDate === todayYmd) ?? null,
    [records, todayYmd],
  );
  const openShift = useMemo(
    () => records.find((r) => r.checkOutAt === null) ?? null,
    [records],
  );
  const todayPlanned = useMemo(
    () => schedule.find((s) => s.workDate === todayYmd) ?? null,
    [schedule, todayYmd],
  );

  const todayStatusLabel = openShift
    ? 'Working'
    : todayRecord
      ? formatStatusLabel(todayRecord.status)
      : 'Not checked in';

  const todayShiftLabel = todayPlanned
    ? todayPlanned.assignmentType === 'OFF'
      ? 'Day off'
      : todayPlanned.shiftName ?? 'Scheduled shift'
    : employee.shiftName ?? 'Unscheduled';

  const todayShiftHours = todayPlanned
    ? todayPlanned.assignmentType === 'SHIFT' && todayPlanned.shiftStart && todayPlanned.shiftEnd
      ? `${todayPlanned.shiftStart} – ${todayPlanned.shiftEnd}`
      : null
    : employee.shiftStart && employee.shiftEnd
      ? `${employee.shiftStart} – ${employee.shiftEnd}`
      : null;

  const firstName = employee.fullName.trim().split(/\s+/)[0] || employee.fullName;

  const savePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPhone(true);
    try {
      const res = await authFetch('/api/my-profile', {
        method: 'PATCH',
        body: JSON.stringify({ phone: phoneInput.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update phone number.');
      onToast('success', 'Phone number updated.');
      await onProfileUpdated();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingPhone(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Welcome, ${firstName}`}
        subtitle={`${employee.employeeCode} · ${employee.position}${employee.outletName ? ` · ${employee.outletName}` : ''}`}
        actions={
          <button
            type="button"
            onClick={() => onNavigate('my-card')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" />
            Open my QR card
          </button>
        }
      />

      {/* Personal KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Today&apos;s status</div>
          <div
            className={`text-lg font-semibold mt-1 ${
              openShift ? 'text-[#0F6B4E]' : 'text-[#14171A]'
            }`}
          >
            {todayStatusLabel}
          </div>
          {todayRecord ? (
            <div className="text-[11px] font-mono text-[#5B6470] mt-0.5 tabular-nums">
              In {formatShortTime(todayRecord.checkInAt)}
              {todayRecord.checkOutAt ? ` · Out ${formatShortTime(todayRecord.checkOutAt)}` : ''}
            </div>
          ) : null}
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Today&apos;s shift</div>
          <div className="text-lg font-semibold text-[#14171A] mt-1 truncate">
            {todayShiftLabel}
          </div>
          {todayShiftHours ? (
            <div className="text-[11px] font-mono text-[#5B6470] mt-0.5 tabular-nums">
              {todayShiftHours}
            </div>
          ) : null}
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Recorded visits</div>
          <div className="font-mono text-2xl font-semibold text-[#14171A] mt-1 tabular-nums">
            {records.length}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Account status</div>
          <div
            className={`text-lg font-semibold mt-1 ${getStatusTextClass(employee.employmentStatus)}`}
          >
            {formatStatusLabel(employee.employmentStatus)}
          </div>
          <div className="text-[11px] text-[#5B6470] mt-0.5">{formatRoleLabel(employee.role)}</div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* This Week Schedule */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#0F6B4E]" />
                <h2 className="font-display text-base font-semibold text-[#14171A]">
                  This week&apos;s schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('shift-planner')}
                className="text-xs font-medium text-[#0F6B4E] hover:underline"
              >
                Full schedule
              </button>
            </div>
            {loading ? (
              <div className="p-5 space-y-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 bg-[#F3F4F6] rounded-lg animate-pulse" />
                ))}
              </div>
            ) : schedule.length === 0 ? (
              <EmptyState
                title="No custom schedule published this week"
                description={
                  employee.shiftName
                    ? `Your default shift (${employee.shiftName}${employee.shiftStart ? ` ${employee.shiftStart}–${employee.shiftEnd}` : ''}) applies unless updated by an administrator.`
                    : 'Your assigned shifts will appear here once scheduled by an administrator.'
                }
              />
            ) : (
              <ul className="divide-y divide-[#EEF0F2]">
                {schedule.map((item) => (
                  <li
                    key={item.id}
                    className={`px-5 py-3 flex items-center justify-between gap-3 text-sm ${
                      item.workDate === todayYmd ? 'bg-[#0F6B4E]/[0.04]' : ''
                    }`}
                  >
                    <div>
                      <div className="font-medium text-[#14171A]">
                        {formatDate(item.workDate)}
                        {item.workDate === todayYmd ? (
                          <span className="ml-2 text-[11px] font-semibold text-[#0F6B4E]">
                            Today
                          </span>
                        ) : null}
                      </div>
                      {item.outletName ? (
                        <div className="text-xs text-[#5B6470]">{item.outletName}</div>
                      ) : null}
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium text-[#14171A]">
                        {item.assignmentType === 'OFF'
                          ? 'Day off'
                          : item.shiftName ?? 'Scheduled shift'}
                      </div>
                      {item.assignmentType === 'SHIFT' && item.shiftStart && item.shiftEnd ? (
                        <div className="text-xs font-mono text-[#5B6470] tabular-nums">
                          {item.shiftStart} – {item.shiftEnd}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Personal Attendance History */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0F6B4E]" />
              <h2 className="font-display text-base font-semibold text-[#14171A]">
                Recent attendance history
              </h2>
            </div>
            {loading ? (
              <div className="p-5 space-y-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 bg-[#F3F4F6] rounded-lg animate-pulse" />
                ))}
              </div>
            ) : records.length === 0 ? (
              <EmptyState
                title="No attendance records yet"
                description="Show your dynamic QR card at the outlet tablet scanner to record check-ins and check-outs."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                      <th className="px-5 py-3">Date</th>
                      <th className="px-4 py-3">Outlet</th>
                      <th className="px-4 py-3">Check-in</th>
                      <th className="px-4 py-3">Check-out</th>
                      <th className="px-4 py-3 text-right">Duration</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F2]">
                    {records.slice(0, 12).map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3 font-mono text-xs text-[#14171A]">
                          {formatDate(r.workDate)}
                        </td>
                        <td className="px-4 py-3 text-[#14171A]">{r.outletName}</td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[#14171A]">
                          {formatShortTime(r.checkInAt)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[#5B6470]">
                          {formatShortTime(r.checkOutAt)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#5B6470]">
                          {formatDurationMinutes(r.workMinutes)}
                        </td>
                        <td className="px-5 py-3 text-xs font-medium">
                          <span className={getStatusTextClass(r.status)}>
                            {formatStatusLabel(r.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: Personal Profile */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col gap-5 h-fit">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E5E7EB]">
            <UserRound className="w-4 h-4 text-[#0F6B4E]" />
            <h2 className="font-display text-base font-semibold text-[#14171A]">My profile</h2>
          </div>

          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#5B6470]">Full name</dt>
              <dd className="font-medium text-[#14171A] mt-0.5">{employee.fullName}</dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-[#5B6470]">Employee ID</dt>
                <dd className="font-mono text-xs text-[#14171A] mt-0.5">{employee.employeeCode}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#5B6470]">Access role</dt>
                <dd className="font-medium text-[#14171A] mt-0.5">
                  {formatRoleLabel(employee.role)}
                </dd>
              </div>
            </div>
            <div>
              <dt className="text-xs text-[#5B6470]">Email</dt>
              <dd className="text-[#14171A] mt-0.5 break-all">{employee.email}</dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-[#5B6470]">Position</dt>
                <dd className="text-[#14171A] mt-0.5">{employee.position}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#5B6470]">Department</dt>
                <dd className="text-[#14171A] mt-0.5">{employee.department}</dd>
              </div>
            </div>
            <div>
              <dt className="text-xs text-[#5B6470]">Assigned outlet</dt>
              <dd className="text-[#14171A] mt-0.5">{employee.outletName ?? 'Unassigned'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#5B6470]">Hire date</dt>
              <dd className="font-mono text-xs text-[#14171A] mt-0.5">
                {formatDate(employee.hireDate)}
              </dd>
            </div>
          </dl>

          <form onSubmit={savePhone} className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">Phone number</span>
              <input
                type="tel"
                maxLength={32}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+62 812..."
                className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
              />
            </label>
            <button
              type="submit"
              disabled={savingPhone}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#14171A] hover:bg-[#262B31] text-white text-xs font-medium disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {savingPhone ? 'Saving…' : 'Update phone'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
