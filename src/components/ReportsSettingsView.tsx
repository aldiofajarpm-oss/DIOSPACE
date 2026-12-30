import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type {
  AttendanceRecord,
  AuditLog,
  EmployeeProfile,
  Outlet,
  SystemSettings,
} from '../types';
import { formatDate, formatDurationMinutes, formatTime, todayIsoDate } from '../lib/format';
import { EmptyState, PageHeader, SkeletonTableRows, StatusText } from './UiPrimitives';

interface ReportResponse {
  startDate: string;
  endDate: string;
  summary: {
    totalRecords: number;
    onTimeCount: number;
    lateCount: number;
    earlyDepartureCount: number;
    totalWorkHours: number;
  };
  records: AttendanceRecord[];
  employeeRollup: Array<{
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
  }>;
}

export function ReportsView({
  currentUser,
  outlets,
  onToast,
}: {
  currentUser: EmployeeProfile;
  outlets: Outlet[];
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [date, setDate] = useState(todayIsoDate());
  const [outletId, setOutletId] = useState('');
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ range, date });
      if (outletId) qs.set('outletId', outletId);
      const res = await authFetch(`/api/reports?${qs.toString()}`);
      if (!res.ok) throw new Error('Failed to load report.');
      const json = (await res.json()) as ReportResponse;
      setData(json);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load report.');
    } finally {
      setLoading(false);
    }
  }, [range, date, outletId, onToast]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams({ range, date });
      if (outletId) qs.set('outletId', outletId);
      const res = await authFetch(`/api/reports/export?${qs.toString()}`);
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bonmanche-attendance-${range}-${date}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('success', 'CSV report downloaded.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        subtitle={
          data
            ? `Attendance summary from ${formatDate(data.startDate)} to ${formatDate(data.endDate)}`
            : 'Daily, weekly, and monthly attendance breakdowns with CSV export'
        }
        actions={
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        }
      />

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#ECEEF1] rounded-lg">
          {(['daily', 'weekly', 'monthly'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                range === r
                  ? 'bg-white text-[#14171A] shadow-sm'
                  : 'text-[#5B6470] hover:text-[#14171A]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Report end date"
          className="px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2] bg-white"
        />
        <select
          value={outletId}
          onChange={(e) => setOutletId(e.target.value)}
          aria-label="Filter report by outlet"
          className="px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
        >
          <option value="">All outlets</option>
          {outlets.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 bg-white border border-[#E5E7EB] rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#E5E7EB] overflow-hidden">
        {[
          { label: 'Total shifts', value: data?.summary.totalRecords ?? 0, tone: 'text-[#14171A]' },
          { label: 'On time', value: data?.summary.onTimeCount ?? 0, tone: 'text-[#0F6B4E]' },
          { label: 'Late arrivals', value: data?.summary.lateCount ?? 0, tone: 'text-[#B45309]' },
          {
            label: 'Early departures',
            value: data?.summary.earlyDepartureCount ?? 0,
            tone: 'text-[#B91C1C]',
          },
          {
            label: 'Total hours',
            value: `${data?.summary.totalWorkHours ?? 0}h`,
            tone: 'text-[#1E3A5F]',
          },
        ].map((item) => (
          <div key={item.label} className="p-5">
            <div className="text-xs text-[#5B6470]">{item.label}</div>
            <div className={`font-display text-2xl font-semibold tabular-nums mt-1 ${item.tone}`}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Employee Rollup */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB]">
          <h2 className="font-display text-base font-semibold text-[#14171A]">
            Employee attendance rollup
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Outlet</th>
                <th className="px-4 py-3 text-right">Shifts</th>
                <th className="px-4 py-3 text-right">Late count</th>
                <th className="px-4 py-3 text-right">Late minutes</th>
                <th className="px-5 py-3 text-right">Work duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F2]">
              {loading ? (
                <SkeletonTableRows rows={4} cols={6} />
              ) : !data || data.employeeRollup.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      title="No attendance data in this period"
                      description="Select a wider range or wait for outlet tablet scans to populate reports."
                    />
                  </td>
                </tr>
              ) : (
                data.employeeRollup.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-[#FAFAFB]">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#14171A]">{row.employeeName}</div>
                      <div className="text-xs text-[#5B6470]">
                        <span className="font-mono">{row.employeeCode}</span> · {row.position}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[#14171A]">{row.outletName}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{row.totalDays}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#B45309]">
                      {row.lateDays}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#5B6470]">
                      {row.totalLateMinutes}m
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#14171A]">
                      {formatDurationMinutes(row.totalWorkMinutes)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Records */}
      {data && data.records.length > 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB]">
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Detailed entries ({data.records.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2]">
                {data.records.slice(0, 30).map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3 font-mono text-xs">{r.workDate}</td>
                    <td className="px-4 py-3 font-medium text-[#14171A]">{r.employeeName}</td>
                    <td className="px-4 py-3 text-[#5B6470]">{r.outletName}</td>
                    <td className="px-4 py-3">
                      <StatusText status={r.status} />
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#5B6470]">
                      {formatDurationMinutes(r.workMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function SettingsView({
  currentUser,
  onToast,
}: {
  currentUser: EmployeeProfile;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const isAdmin = currentUser.role === 'ADMIN';
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const res = await authFetch('/api/settings');
      if (res.ok) {
        const data = (await res.json()) as { settings: SystemSettings };
        setSettings(data.settings);
      }
      if (isAdmin) {
        const logRes = await authFetch('/api/audit-logs');
        if (logRes.ok) {
          const logData = (await logRes.json()) as { logs: AuditLog[] };
          setAuditLogs(logData.logs);
        }
      }
    } catch {
      onToast('error', 'Could not load settings.');
    }
  }, [isAdmin, onToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await authFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          qrTtlSeconds: Number(settings.qrTtlSeconds),
          duplicateCooldownSeconds: Number(settings.duplicateCooldownSeconds),
          defaultGeofenceMeters: Number(settings.defaultGeofenceMeters),
          defaultGracePeriodMinutes: Number(settings.defaultGracePeriodMinutes),
          enforceGeofence: settings.enforceGeofence,
          enforceOutletMatch: settings.enforceOutletMatch,
          allowMultipleCyclesPerDay: settings.allowMultipleCyclesPerDay,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update settings.');
      setSettings(data.settings);
      onToast('success', 'Attendance rules updated.');
      await loadAll();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        subtitle="QR token security policies, geofence validation rules, and immutable audit logs"
      />

      {settings ? (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E5E7EB] rounded-xl p-6 max-w-3xl space-y-6"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Attendance &amp; QR security rules
            </h2>
            <p className="text-xs text-[#5B6470] mt-0.5">
              Changes take effect immediately on all server-side QR validations.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">QR expiration (seconds)</span>
              <input
                type="number"
                min={15}
                max={120}
                disabled={!isAdmin}
                value={settings.qrTtlSeconds}
                onChange={(e) =>
                  setSettings({ ...settings, qrTtlSeconds: Number(e.target.value) })
                }
                className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2] disabled:bg-[#F3F4F6]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">
                Duplicate scan cooldown (seconds)
              </span>
              <input
                type="number"
                min={5}
                max={300}
                disabled={!isAdmin}
                value={settings.duplicateCooldownSeconds}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    duplicateCooldownSeconds: Number(e.target.value),
                  })
                }
                className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2] disabled:bg-[#F3F4F6]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">
                Default geofence radius (meters)
              </span>
              <input
                type="number"
                min={15}
                max={5000}
                disabled={!isAdmin}
                value={settings.defaultGeofenceMeters}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultGeofenceMeters: Number(e.target.value),
                  })
                }
                className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2] disabled:bg-[#F3F4F6]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">
                Default grace period (minutes)
              </span>
              <input
                type="number"
                min={0}
                max={120}
                disabled={!isAdmin}
                value={settings.defaultGracePeriodMinutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultGracePeriodMinutes: Number(e.target.value),
                  })
                }
                className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2] disabled:bg-[#F3F4F6]"
              />
            </label>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#EEF0F2]">
            {[
              {
                key: 'enforceGeofence' as const,
                title: 'Enforce GPS geofence verification',
                desc: 'Reject tablet scans when GPS is unavailable or outside the outlet radius.',
              },
              {
                key: 'enforceOutletMatch' as const,
                title: 'Enforce assigned outlet check',
                desc: 'Require employees to scan at the specific outlet they are assigned to.',
              },
              {
                key: 'allowMultipleCyclesPerDay' as const,
                title: 'Allow split-shift check-in cycles',
                desc: 'Permit employees who checked out earlier to start a new check-in cycle the same day.',
              },
            ].map((opt) => (
              <label
                key={opt.key}
                className="flex items-start gap-3 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={settings[opt.key]}
                  onChange={(e) =>
                    setSettings({ ...settings, [opt.key]: e.target.checked })
                  }
                  className="mt-1 rounded border-[#D8DCE2]"
                />
                <div>
                  <div className="text-sm font-medium text-[#14171A]">{opt.title}</div>
                  <div className="text-xs text-[#5B6470]">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>

          {isAdmin ? (
            <div className="pt-3 border-t border-[#EEF0F2] flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save rules'}
              </button>
            </div>
          ) : null}
        </form>
      ) : null}

      {isAdmin ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB]">
            <h2 className="font-display text-base font-semibold text-[#14171A]">Audit logs</h2>
          </div>
          {auditLogs.length === 0 ? (
            <EmptyState
              title="No audit events yet"
              description="Administrative actions, employee changes, attendance corrections, and scanner registrations are recorded here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                    <th className="px-5 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-5 py-3">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F2]">
                  {auditLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-5 py-3 text-xs font-mono tabular-nums text-[#5B6470] whitespace-nowrap">
                        {formatDate(l.createdAt)} · {formatTime(l.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[#14171A]">{l.actorEmail}</div>
                        <div className="text-[11px] text-[#5B6470]">{l.actorRole}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#14171A]">{l.action}</td>
                      <td className="px-5 py-3 text-xs text-[#5B6470]">
                        {l.entityType} {l.entityId ? `#${l.entityId}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
