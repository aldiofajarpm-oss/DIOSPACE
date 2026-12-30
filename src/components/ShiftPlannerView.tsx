import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type {
  EmployeeProfile,
  Outlet,
  PlannerEmployee,
  Shift,
  ShiftAssignment,
} from '../types';
import { EmptyState, Modal, PageHeader } from './UiPrimitives';

function toYmdLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMondayYmd(date: Date): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0=Sun .. 6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return toYmdLocal(copy);
}

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toYmdLocal(dt);
}

function formatDayHeader(ymd: string): { weekday: string; dayNum: string; monthShort: string } {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
    dayNum: String(d),
    monthShort: dt.toLocaleDateString('en-US', { month: 'short' }),
  };
}

function formatRangeLabel(startYmd: string, endYmd: string): string {
  const [sy, sm, sd] = startYmd.split('-').map(Number);
  const [ey, em, ed] = endYmd.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const sText = start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const eText = end.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${sText} – ${eText}`;
}

const SHIFT_TONES = [
  'bg-[#0F6B4E]/10 border-[#0F6B4E]/25 text-[#0B523C]',
  'bg-[#1D4ED8]/8 border-[#1D4ED8]/20 text-[#1E3A8A]',
  'bg-[#B45309]/10 border-[#B45309]/25 text-[#92400E]',
  'bg-[#475569]/10 border-[#475569]/25 text-[#1E293B]',
];

export function ShiftPlannerView({
  currentUser,
  outlets,
  shifts,
  onToast,
}: {
  currentUser: EmployeeProfile;
  outlets: Outlet[];
  shifts: Shift[];
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const isAdmin = currentUser.role === 'ADMIN';

  const todayYmd = useMemo(() => toYmdLocal(new Date()), []);
  const [weekStart, setWeekStart] = useState(() => getMondayYmd(new Date()));
  const [selectedOutletId, setSelectedOutletId] = useState<string>(() =>
    outlets[0] ? String(outlets[0].id) : '',
  );

  const [staff, setStaff] = useState<PlannerEmployee[]>([]);
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Modal state for assigning a cell
  const [activeCell, setActiveCell] = useState<{
    employee: PlannerEmployee;
    workDate: string;
    existing: ShiftAssignment | null;
  } | null>(null);
  const [cellType, setCellType] = useState<'SHIFT' | 'OFF'>('SHIFT');
  const [cellShiftId, setCellShiftId] = useState<string>('');
  const [cellNotes, setCellNotes] = useState('');
  const [savingCell, setSavingCell] = useState(false);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const weekEnd = weekDates[6];

  const activeShifts = useMemo(() => shifts.filter((s) => s.isActive), [shifts]);

  const shiftToneMap = useMemo(() => {
    const map = new Map<number, string>();
    activeShifts.forEach((s, idx) => {
      map.set(s.id, SHIFT_TONES[idx % SHIFT_TONES.length]);
    });
    return map;
  }, [activeShifts]);

  // Keep selected outlet valid when outlets load
  useEffect(() => {
    if (!selectedOutletId && outlets.length > 0) {
      setSelectedOutletId(String(outlets[0].id));
    }
  }, [outlets, selectedOutletId]);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      if (!isAdmin) {
        const params = new URLSearchParams({ start: weekStart, end: weekEnd });
        const res = await authFetch(`/api/my-schedule?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load your schedule.');
        setAssignments((data.assignments ?? []) as ShiftAssignment[]);
        return;
      }

      const params = new URLSearchParams({ start: weekStart, end: weekEnd });
      if (selectedOutletId) {
        params.set('outletId', selectedOutletId);
      }
      const res = await authFetch(`/api/shift-assignments?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load shift planner.');
      setStaff((data.employees ?? []) as PlannerEmployee[]);
      setAssignments((data.assignments ?? []) as ShiftAssignment[]);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load schedule.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, weekStart, weekEnd, selectedOutletId, onToast]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const assignmentMap = useMemo(() => {
    const map = new Map<string, ShiftAssignment>();
    for (const a of assignments) {
      map.set(`${a.employeeId}:${a.workDate}`, a);
    }
    return map;
  }, [assignments]);

  const myAssignmentByDate = useMemo(() => {
    const map = new Map<string, ShiftAssignment>();
    for (const a of assignments) {
      map.set(a.workDate, a);
    }
    return map;
  }, [assignments]);

  const stats = useMemo(() => {
    const scheduled = assignments.filter((a) => a.assignmentType === 'SHIFT').length;
    const daysOff = assignments.filter((a) => a.assignmentType === 'OFF').length;
    const totalSlots = staff.length * 7;
    const unassigned = Math.max(0, totalSlots - assignments.length);
    const todayScheduled = assignments.filter(
      (a) => a.workDate === todayYmd && a.assignmentType === 'SHIFT',
    ).length;
    return { scheduled, daysOff, unassigned, todayScheduled };
  }, [assignments, staff.length, todayYmd]);

  const dailyCoverage = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of weekDates) {
      const count = assignments.filter(
        (a) => a.workDate === d && a.assignmentType === 'SHIFT',
      ).length;
      map.set(d, count);
    }
    return map;
  }, [assignments, weekDates]);

  const openCellEditor = (employee: PlannerEmployee, workDate: string) => {
    const existing = assignmentMap.get(`${employee.id}:${workDate}`) ?? null;
    setActiveCell({ employee, workDate, existing });
    if (existing) {
      setCellType(existing.assignmentType);
      setCellShiftId(
        existing.shiftId
          ? String(existing.shiftId)
          : employee.defaultShiftId
            ? String(employee.defaultShiftId)
            : activeShifts[0]
              ? String(activeShifts[0].id)
              : '',
      );
      setCellNotes(existing.notes ?? '');
    } else {
      setCellType('SHIFT');
      setCellShiftId(
        employee.defaultShiftId
          ? String(employee.defaultShiftId)
          : activeShifts[0]
            ? String(activeShifts[0].id)
            : '',
      );
      setCellNotes('');
    }
  };

  const saveCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCell) return;
    setSavingCell(true);
    try {
      const res = await authFetch('/api/shift-assignments', {
        method: 'PUT',
        body: JSON.stringify({
          employeeId: activeCell.employee.id,
          workDate: activeCell.workDate,
          assignmentType: cellType,
          shiftId: cellType === 'SHIFT' ? Number(cellShiftId) : null,
          notes: cellNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save shift assignment.');
      onToast(
        'success',
        cellType === 'OFF'
          ? `${activeCell.employee.fullName} marked Day Off.`
          : `Shift saved for ${activeCell.employee.fullName}.`,
      );
      setActiveCell(null);
      await loadSchedule();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingCell(false);
    }
  };

  const clearCell = async () => {
    if (!activeCell?.existing) return;
    setSavingCell(true);
    try {
      const res = await authFetch(`/api/shift-assignments/${activeCell.existing.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not clear assignment.');
      onToast('success', 'Schedule entry cleared.');
      setActiveCell(null);
      await loadSchedule();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSavingCell(false);
    }
  };

  const copyLastWeek = async () => {
    if (!selectedOutletId) {
      onToast('error', 'Select a single outlet first to copy last week.');
      return;
    }
    const prevStart = addDays(weekStart, -7);
    if (
      !window.confirm(
        `Copy schedule from ${formatRangeLabel(prevStart, addDays(prevStart, 6))} into this week? Existing entries for the same days will be replaced.`,
      )
    ) {
      return;
    }
    setBulkBusy(true);
    try {
      const res = await authFetch('/api/shift-assignments/copy-week', {
        method: 'POST',
        body: JSON.stringify({
          sourceStart: prevStart,
          targetStart: weekStart,
          outletId: Number(selectedOutletId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not copy previous week.');
      onToast('success', `Copied ${data.copiedCount} shift entries from last week.`);
      await loadSchedule();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Copy failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const fillDefaults = async () => {
    if (!selectedOutletId) {
      onToast('error', 'Select a single outlet first to fill defaults.');
      return;
    }
    setBulkBusy(true);
    try {
      const res = await authFetch('/api/shift-assignments/fill-defaults', {
        method: 'POST',
        body: JSON.stringify({
          start: weekStart,
          outletId: Number(selectedOutletId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not fill default shifts.');
      onToast(
        'success',
        data.createdCount > 0
          ? `Filled ${data.createdCount} empty slots with each employee's default shift.`
          : 'All empty slots already have assignments.',
      );
      await loadSchedule();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Auto-fill failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  // --- Employee Self-Service Read-Only Weekly Schedule ---
  if (!isAdmin) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="My shift schedule"
          subtitle="Your planned shifts and days off for the selected week"
        />

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDays(w, -7))}
              className="p-2 rounded-lg border border-[#D8DCE2] hover:bg-[#F3F4F6] text-[#14171A]"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(getMondayYmd(new Date()))}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] hover:bg-[#F3F4F6] text-[#14171A]"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDays(w, 7))}
              className="p-2 rounded-lg border border-[#D8DCE2] hover:bg-[#F3F4F6] text-[#14171A]"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="text-sm font-medium text-[#14171A] flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#0F6B4E]" />
            {formatRangeLabel(weekStart, weekEnd)}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDates.map((dateStr) => {
            const entry = myAssignmentByDate.get(dateStr) ?? null;
            const dInfo = formatDayHeader(dateStr);
            const isToday = dateStr === todayYmd;
            return (
              <div
                key={dateStr}
                className={`rounded-xl border p-4 bg-white flex flex-col gap-3 ${
                  isToday ? 'border-[#0F6B4E] ring-1 ring-[#0F6B4E]/20' : 'border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span
                    className={`text-xs font-medium ${
                      isToday ? 'text-[#0F6B4E]' : 'text-[#5B6470]'
                    }`}
                  >
                    {dInfo.weekday}
                  </span>
                  <span className="font-mono text-sm font-semibold text-[#14171A]">
                    {dInfo.dayNum} {dInfo.monthShort}
                  </span>
                </div>

                {loading ? (
                  <div className="h-12 rounded-lg bg-[#F3F4F6] animate-pulse" />
                ) : entry ? (
                  entry.assignmentType === 'OFF' ? (
                    <div className="rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] p-3">
                      <div className="text-xs font-semibold text-[#5B6470]">Day off</div>
                      {entry.notes ? (
                        <div className="text-[11px] text-[#5B6470] mt-1">{entry.notes}</div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-lg bg-[#0F6B4E]/10 border border-[#0F6B4E]/25 p-3">
                      <div className="text-xs font-semibold text-[#0B523C]">
                        {entry.shiftName ?? 'Scheduled shift'}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#0F6B4E] mt-1">
                        {entry.shiftStart} – {entry.shiftEnd}
                      </div>
                      {entry.outletName ? (
                        <div className="text-[11px] text-[#5B6470] mt-1.5 truncate">
                          {entry.outletName}
                        </div>
                      ) : null}
                      {entry.notes ? (
                        <div className="text-[11px] text-[#5B6470] mt-1 italic">{entry.notes}</div>
                      ) : null}
                    </div>
                  )
                ) : (
                  <div className="rounded-lg border border-dashed border-[#D8DCE2] p-3 text-xs text-[#5B6470]">
                    {currentUser.shiftName ? (
                      <>
                        <div className="font-medium text-[#14171A]">Default: {currentUser.shiftName}</div>
                        {currentUser.shiftStart && currentUser.shiftEnd ? (
                          <div className="font-mono text-[11px] mt-0.5">
                            {currentUser.shiftStart} – {currentUser.shiftEnd}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      'Not scheduled'
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // --- Admin Interactive Weekly Roster Planner ---
  const noAssignedOutlet = false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Shift planner"
        subtitle="Plan weekly rosters by outlet. Attendance late and early checks automatically follow each day's assigned shift."
        actions={
          <>
            <button
              type="button"
              disabled={bulkBusy || !selectedOutletId || activeShifts.length === 0}
              onClick={() => void copyLastWeek()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] bg-white hover:bg-[#F3F4F6] text-[#14171A] disabled:opacity-45 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy last week
            </button>
            <button
              type="button"
              disabled={bulkBusy || !selectedOutletId || activeShifts.length === 0}
              onClick={() => void fillDefaults()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white disabled:opacity-45 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Fill defaults
            </button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDays(w, -7))}
              className="p-2 rounded-lg border border-[#D8DCE2] hover:bg-[#F3F4F6] text-[#14171A]"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(getMondayYmd(new Date()))}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] hover:bg-[#F3F4F6] text-[#14171A]"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDays(w, 7))}
              className="p-2 rounded-lg border border-[#D8DCE2] hover:bg-[#F3F4F6] text-[#14171A]"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <span className="text-sm font-semibold text-[#14171A] px-1">
            {formatRangeLabel(weekStart, weekEnd)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedOutletId}
            onChange={(e) => setSelectedOutletId(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] bg-white text-[#14171A]"
            aria-label="Filter by outlet"
          >
            <option value="">All outlets</option>
            {outlets.map((o) => (
              <option key={o.id} value={String(o.id)}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Scheduled shifts</div>
          <div className="font-mono text-2xl font-semibold text-[#14171A] mt-1 tabular-nums">
            {stats.scheduled}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Days off</div>
          <div className="font-mono text-2xl font-semibold text-[#14171A] mt-1 tabular-nums">
            {stats.daysOff}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Unassigned slots</div>
          <div className="font-mono text-2xl font-semibold text-[#5B6470] mt-1 tabular-nums">
            {stats.unassigned}
          </div>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5">
          <div className="text-xs text-[#5B6470]">Scheduled today</div>
          <div className="font-mono text-2xl font-semibold text-[#0F6B4E] mt-1 tabular-nums">
            {stats.todayScheduled}
          </div>
        </div>
      </div>

      {/* Shift Legend */}
      {activeShifts.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#5B6470]">
          {activeShifts.map((s) => (
            <div key={s.id} className="inline-flex items-center gap-1.5">
              <span
                className={`inline-block w-2.5 h-2.5 rounded-sm border ${
                  shiftToneMap.get(s.id) ?? SHIFT_TONES[0]
                }`}
              />
              <span className="font-medium text-[#14171A]">{s.name}</span>
              <span className="font-mono tabular-nums">
                {s.startTime}–{s.endTime}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {/* Roster Matrix */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        {noAssignedOutlet ? (
          <EmptyState
            title="No outlet assigned"
            description="Ask an administrator to assign your manager account to an outlet before planning weekly shifts."
          />
        ) : loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-[#F3F4F6] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : staff.length === 0 ? (
          <EmptyState
            title="No staff available for scheduling"
            description="Add active employees assigned to this outlet first, then return here to plan their weekly shifts."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB]">
                  <th className="sticky left-0 z-10 bg-[#FAFAFB] px-4 py-3 text-xs font-medium text-[#5B6470] w-56 border-r border-[#EEF0F2]">
                    Employee
                  </th>
                  {weekDates.map((d) => {
                    const info = formatDayHeader(d);
                    const isToday = d === todayYmd;
                    return (
                      <th
                        key={d}
                        className={`px-2 py-3 text-center text-xs font-medium border-r last:border-r-0 border-[#EEF0F2] ${
                          isToday ? 'text-[#0F6B4E] bg-[#0F6B4E]/5' : 'text-[#5B6470]'
                        }`}
                      >
                        <div>{info.weekday}</div>
                        <div
                          className={`font-mono text-sm mt-0.5 tabular-nums ${
                            isToday ? 'font-semibold text-[#0F6B4E]' : 'text-[#14171A]'
                          }`}
                        >
                          {info.dayNum} {info.monthShort}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2]">
                {staff.map((person) => (
                  <tr key={person.id} className="hover:bg-[#FAFAFB]/60">
                    <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-[#EEF0F2]">
                      <div className="text-sm font-medium text-[#14171A] truncate">
                        {person.fullName}
                      </div>
                      <div className="text-[11px] text-[#5B6470] truncate mt-0.5">
                        {person.position}
                        {person.outletName && !selectedOutletId ? ` · ${person.outletName}` : ''}
                      </div>
                    </td>
                    {weekDates.map((dateStr) => {
                      const entry = assignmentMap.get(`${person.id}:${dateStr}`) ?? null;
                      const isToday = dateStr === todayYmd;
                      const tone =
                        entry?.assignmentType === 'SHIFT' && entry.shiftId
                          ? shiftToneMap.get(entry.shiftId) ?? SHIFT_TONES[0]
                          : '';

                      return (
                        <td
                          key={dateStr}
                          className={`p-1.5 align-middle border-r last:border-r-0 border-[#EEF0F2] ${
                            isToday ? 'bg-[#0F6B4E]/[0.025]' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openCellEditor(person, dateStr)}
                            className={`w-full min-h-[58px] px-2 py-1.5 rounded-lg text-left transition-colors flex flex-col justify-center ${
                              entry
                                ? entry.assignmentType === 'OFF'
                                  ? 'bg-[#F3F4F6] border border-[#E5E7EB] text-[#5B6470] hover:border-[#D8DCE2]'
                                  : `border ${tone} hover:brightness-95`
                                : 'border border-dashed border-transparent hover:border-[#D8DCE2] hover:bg-[#F6F7F8] text-[#9AA3AE]'
                            }`}
                          >
                            {entry ? (
                              entry.assignmentType === 'OFF' ? (
                                <>
                                  <span className="text-[11px] font-semibold">OFF</span>
                                  {entry.notes ? (
                                    <span className="text-[10px] truncate mt-0.5">
                                      {entry.notes}
                                    </span>
                                  ) : null}
                                </>
                              ) : (
                                <>
                                  <span className="text-[11px] font-semibold leading-tight truncate">
                                    {entry.shiftName ?? 'Shift'}
                                  </span>
                                  <span className="text-[10px] font-mono tabular-nums opacity-85 mt-0.5">
                                    {entry.shiftStart}–{entry.shiftEnd}
                                  </span>
                                  {entry.notes ? (
                                    <span className="text-[10px] opacity-75 truncate mt-0.5">
                                      {entry.notes}
                                    </span>
                                  ) : null}
                                </>
                              )
                            ) : (
                              <span className="text-[11px] text-center opacity-70">+ Assign</span>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#E5E7EB] bg-[#FAFAFB] text-xs">
                  <td className="sticky left-0 z-10 bg-[#FAFAFB] px-4 py-2.5 font-medium text-[#5B6470] border-r border-[#EEF0F2]">
                    Daily coverage
                  </td>
                  {weekDates.map((d) => {
                    const count = dailyCoverage.get(d) ?? 0;
                    return (
                      <td
                        key={d}
                        className={`px-2 py-2.5 text-center font-mono tabular-nums border-r last:border-r-0 border-[#EEF0F2] ${
                          count === 0 ? 'text-[#9AA3AE]' : 'text-[#14171A] font-semibold'
                        }`}
                      >
                        {count} staff
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Assign / Edit Shift Modal */}
      <Modal
        open={Boolean(activeCell)}
        title={activeCell ? activeCell.employee.fullName : 'Assign shift'}
        subtitle={
          activeCell
            ? `${activeCell.employee.position} · ${formatDayHeader(activeCell.workDate).weekday}, ${activeCell.workDate}`
            : undefined
        }
        onClose={() => setActiveCell(null)}
        maxWidth="max-w-md"
      >
        {activeCell ? (
          <form onSubmit={saveCell} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCellType('SHIFT')}
                className={`py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors ${
                  cellType === 'SHIFT'
                    ? 'border-[#0F6B4E] bg-[#0F6B4E]/10 text-[#0B523C]'
                    : 'border-[#D8DCE2] bg-white text-[#5B6470]'
                }`}
              >
                Assign shift
              </button>
              <button
                type="button"
                onClick={() => setCellType('OFF')}
                className={`py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors ${
                  cellType === 'OFF'
                    ? 'border-[#14171A] bg-[#14171A] text-white'
                    : 'border-[#D8DCE2] bg-white text-[#5B6470]'
                }`}
              >
                Day off (OFF)
              </button>
            </div>

            {cellType === 'SHIFT' ? (
              <label className="block">
                <span className="text-xs font-medium text-[#5B6470]">Select shift</span>
                <select
                  required
                  value={cellShiftId}
                  onChange={(e) => setCellShiftId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
                >
                  {activeShifts.length === 0 ? (
                    <option value="">No active shifts configured</option>
                  ) : null}
                  {activeShifts.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name} ({s.startTime} – {s.endTime})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="block">
              <span className="text-xs font-medium text-[#5B6470]">Note (optional)</span>
              <input
                type="text"
                maxLength={240}
                value={cellNotes}
                onChange={(e) => setCellNotes(e.target.value)}
                placeholder={cellType === 'OFF' ? 'e.g. Weekly day off' : 'e.g. Opening station'}
                className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
              />
            </label>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E5E7EB]">
              <div>
                {activeCell.existing ? (
                  <button
                    type="button"
                    disabled={savingCell}
                    onClick={() => void clearCell()}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveCell(null)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCell || (cellType === 'SHIFT' && !cellShiftId)}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white disabled:opacity-50"
                >
                  {savingCell ? 'Saving…' : 'Save schedule'}
                </button>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
