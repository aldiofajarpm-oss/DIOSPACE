import { useCallback, useEffect, useState } from 'react';
import { Pencil, Search } from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type { AttendanceEvent, AttendanceRecord, EmployeeProfile, Outlet } from '../types';
import {
  formatDate,
  formatDurationMinutes,
  formatShortTime,
  formatTime,
  todayIsoDate,
} from '../lib/format';
import { EmptyState, Modal, PageHeader, SkeletonTableRows, StatusText } from './UiPrimitives';

export function AttendanceView({
  currentUser,
  outlets,
  onToast,
}: {
  currentUser: EmployeeProfile;
  outlets: Outlet[];
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [tab, setTab] = useState<'records' | 'events'>('records');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [events, setEvents] = useState<AttendanceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(todayIsoDate());
  const [outletFilter, setOutletFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [correcting, setCorrecting] = useState<AttendanceRecord | null>(null);
  const [correctionForm, setCorrectionForm] = useState({
    status: 'CORRECTED',
    checkInAt: '',
    checkOutAt: '',
    lateMinutes: 0,
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const toLocalDateTimeInput = (iso: string | null | undefined): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const canCorrect = currentUser.role === 'ADMIN';

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dateFilter) qs.set('date', dateFilter);
      if (outletFilter) qs.set('outletId', outletFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await authFetch(`/api/attendance?${qs.toString()}`);
      if (!res.ok) throw new Error('Failed to load attendance records.');
      const data = (await res.json()) as { records: AttendanceRecord[] };
      setRecords(data.records);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load attendance.');
    } finally {
      setLoading(false);
    }
  }, [dateFilter, outletFilter, statusFilter, search, onToast]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/attendance-events');
      if (!res.ok) throw new Error('Failed to load scan events.');
      const data = (await res.json()) as { events: AttendanceEvent[] };
      setEvents(data.events);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load scan events.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (tab === 'records') {
      const t = window.setTimeout(() => void loadRecords(), 160);
      return () => window.clearTimeout(t);
    }
    void loadEvents();
  }, [tab, loadRecords, loadEvents]);

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correcting) return;
    setSaving(true);
    try {
      const nextCheckInIso = correctionForm.checkInAt
        ? new Date(correctionForm.checkInAt).toISOString()
        : undefined;
      const nextCheckOutIso = correctionForm.checkOutAt
        ? new Date(correctionForm.checkOutAt).toISOString()
        : null;
      if (
        nextCheckInIso &&
        nextCheckOutIso &&
        new Date(nextCheckOutIso).getTime() < new Date(nextCheckInIso).getTime()
      ) {
        onToast('error', 'Check-out time cannot be earlier than check-in time.');
        setSaving(false);
        return;
      }
      const res = await authFetch(`/api/attendance/${correcting.id}/correct`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: correctionForm.status,
          checkInAt: nextCheckInIso,
          checkOutAt: nextCheckOutIso,
          lateMinutes: Number(correctionForm.lateMinutes),
          notes: correctionForm.notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Correction failed.');
      onToast('success', 'Attendance record corrected and logged.');
      setCorrecting(null);
      await loadRecords();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Correction failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Attendance logs"
        subtitle="Daily check-in/check-out records, late flags, manual corrections, and scanner verification events"
        actions={
          <div className="flex items-center gap-1 p-1 bg-[#ECEEF1] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('records')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'records'
                  ? 'bg-white text-[#14171A] shadow-sm'
                  : 'text-[#5B6470] hover:text-[#14171A]'
              }`}
            >
              Daily records
            </button>
            <button
              type="button"
              onClick={() => setTab('events')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'events'
                  ? 'bg-white text-[#14171A] shadow-sm'
                  : 'text-[#5B6470] hover:text-[#14171A]'
              }`}
            >
              Scan events
            </button>
          </div>
        }
      />

      {tab === 'records' ? (
        <>
          <div className="flex flex-col sm:flex-row flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#5B6470] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee name or ID…"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
              />
            </div>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by date"
              className="px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2] bg-white"
            />
            {dateFilter ? (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] bg-white hover:bg-[#F3F4F6] text-[#5B6470]"
              >
                All dates
              </button>
            ) : null}
            <select
              value={outletFilter}
              onChange={(e) => setOutletFilter(e.target.value)}
              aria-label="Filter by outlet"
              className="px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              <option value="">All outlets</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              <option value="">All statuses</option>
              <option value="PRESENT">On time</option>
              <option value="LATE">Late</option>
              <option value="EARLY_DEPARTURE">Early out</option>
              <option value="COMPLETED">Completed</option>
              <option value="CORRECTED">Corrected</option>
            </select>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-4 py-3">Date &amp; Outlet</th>
                    <th className="px-4 py-3">Check-in</th>
                    <th className="px-4 py-3">Check-out</th>
                    <th className="px-4 py-3 text-right">Duration</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F2]">
                  {loading ? (
                    <SkeletonTableRows rows={5} cols={7} />
                  ) : records.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState
                          title="No attendance records for this filter"
                          description="Switch dates or clear filters to inspect previous attendance history."
                        />
                      </td>
                    </tr>
                  ) : (
                    records.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#FAFAFB]">
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-[#14171A]">{rec.employeeName}</div>
                          <div className="text-xs text-[#5B6470]">
                            <span className="font-mono">{rec.employeeCode}</span> · {rec.position}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-[#14171A] whitespace-nowrap">
                            {formatDate(rec.workDate)}
                          </div>
                          <div className="text-xs text-[#5B6470]">{rec.outletName}</div>
                        </td>
                        <td className="px-4 py-3.5 font-mono tabular-nums">
                          {formatShortTime(rec.checkInAt)}
                          {rec.lateMinutes > 0 ? (
                            <div className="text-[11px] font-sans text-[#B45309]">
                              +{rec.lateMinutes}m late
                            </div>
                          ) : null}
                          {rec.checkInDistanceMeters != null ? (
                            <div className="text-[11px] font-sans text-[#5B6470]">
                              {rec.checkInDistanceMeters}m away
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 font-mono tabular-nums">
                          {formatShortTime(rec.checkOutAt)}
                          {rec.earlyDepartureMinutes > 0 ? (
                            <div className="text-[11px] font-sans text-[#B45309]">
                              -{rec.earlyDepartureMinutes}m early
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#5B6470]">
                          {formatDurationMinutes(rec.workMinutes)}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusText status={rec.status} />
                          {rec.notes ? (
                            <div className="text-[11px] text-[#5B6470] max-w-[160px] truncate mt-0.5">
                              {rec.notes}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {canCorrect ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCorrecting(rec);
                                setCorrectionForm({
                                  status: rec.status === 'CORRECTED' ? 'CORRECTED' : rec.status,
                                  checkInAt: toLocalDateTimeInput(rec.checkInAt),
                                  checkOutAt: toLocalDateTimeInput(rec.checkOutAt),
                                  lateMinutes: rec.lateMinutes,
                                  notes: rec.notes ?? '',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Correct
                            </button>
                          ) : (
                            <span className="text-xs text-[#9CA3AF]">View only</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                  <th className="px-5 py-3">Time</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-5 py-3 text-right">Distance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2]">
                {loading ? (
                  <SkeletonTableRows rows={5} cols={6} />
                ) : events.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        title="No scan events recorded"
                        description="Accepted and rejected QR scans (expired tokens, duplicates, geofence checks) are logged here."
                      />
                    </td>
                  </tr>
                ) : (
                  events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-5 py-3.5 font-mono tabular-nums text-xs text-[#5B6470] whitespace-nowrap">
                        {formatTime(ev.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[#14171A]">
                          {ev.employeeName ?? 'Unverified'}
                        </div>
                        {ev.employeeCode ? (
                          <div className="text-xs font-mono text-[#5B6470]">{ev.employeeCode}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-[#14171A]">{ev.outletName ?? '—'}</td>
                      <td className="px-4 py-3.5">
                        <StatusText status={ev.action} />
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#5B6470] max-w-sm">
                        <span className="font-mono text-[#14171A]">{ev.reasonCode}</span> —{' '}
                        {ev.message}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-xs text-[#5B6470]">
                        {ev.distanceMeters != null ? `${ev.distanceMeters}m` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Attendance Correction Modal */}
      <Modal
        open={Boolean(correcting)}
        title="Correct attendance record"
        subtitle={
          correcting
            ? `${correcting.employeeName} · ${formatDate(correcting.workDate)}`
            : undefined
        }
        onClose={() => setCorrecting(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitCorrection} className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Status</span>
            <select
              value={correctionForm.status}
              onChange={(e) => setCorrectionForm({ ...correctionForm, status: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              <option value="PRESENT">On time</option>
              <option value="LATE">Late</option>
              <option value="EARLY_DEPARTURE">Early out</option>
              <option value="COMPLETED">Completed</option>
              <option value="CORRECTED">Corrected</option>
            </select>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">Check-in time</span>
              <input
                type="datetime-local"
                value={correctionForm.checkInAt}
                onChange={(e) =>
                  setCorrectionForm({ ...correctionForm, checkInAt: e.target.value })
                }
                className="mt-1 w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-[#D8DCE2]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">Check-out time</span>
              <input
                type="datetime-local"
                value={correctionForm.checkOutAt}
                onChange={(e) =>
                  setCorrectionForm({ ...correctionForm, checkOutAt: e.target.value })
                }
                className="mt-1 w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-[#D8DCE2]"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Late minutes</span>
            <input
              type="number"
              min={0}
              max={720}
              value={correctionForm.lateMinutes}
              onChange={(e) =>
                setCorrectionForm({ ...correctionForm, lateMinutes: Number(e.target.value) })
              }
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">
              Reason note (recorded in audit log)
            </span>
            <textarea
              required
              minLength={3}
              rows={3}
              value={correctionForm.notes}
              onChange={(e) => setCorrectionForm({ ...correctionForm, notes: e.target.value })}
              placeholder="Explain why this attendance record is being adjusted…"
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setCorrecting(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] text-white disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save correction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
