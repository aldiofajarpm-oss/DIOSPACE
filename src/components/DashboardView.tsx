import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type { AppRoute, AttendanceEvent, EmployeeProfile } from '../types';
import { formatDate, formatStatusLabel, formatTime, getStatusTextClass } from '../lib/format';
import { EmptyState, PageHeader } from './UiPrimitives';

interface DashboardResponse {
  date: string;
  kpis: {
    totalEmployees: number;
    presentToday: number;
    lateArrivals: number;
    absentEmployees: number;
    currentlyWorking: number;
  };
  outletSummary: Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    geofenceRadiusMeters: number;
    assigned: number;
    present: number;
    late: number;
    absent: number;
  }>;
  recentEvents: AttendanceEvent[];
}

export function DashboardView({
  employee,
  onNavigate,
  onRefreshOutlets,
  onToast,
}: {
  employee: EmployeeProfile;
  onNavigate: (route: AppRoute) => void;
  onRefreshOutlets: () => Promise<void>;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [initializing, setInitializing] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/dashboard');
      if (!res.ok) throw new Error('Could not load dashboard metrics.');
      const json = (await res.json()) as DashboardResponse;
      setData(json);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleInitStarterStructure = async () => {
    setInitializing(true);
    try {
      const res = await authFetch('/api/setup/starter-structure', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Setup failed.');
      onToast(
        'success',
        `Added ${json.createdOutlets} outlets and ${json.createdShifts} shift templates.`,
      );
      await onRefreshOutlets();
      await loadDashboard();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to initialize outlets.');
    } finally {
      setInitializing(false);
    }
  };

  const kpis = data?.kpis;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Operations overview"
        subtitle={
          data
            ? `Live attendance snapshot for ${formatDate(data.date)}`
            : 'Daily workforce attendance across BONMANCHE outlets'
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] bg-white hover:bg-[#F3F4F6] text-[#14171A] transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white transition-colors whitespace-nowrap"
            >
              Open scanner
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </>
        }
      />

      {/* 5-Column KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 bg-white border border-[#E5E7EB] rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#E5E7EB] overflow-hidden">
        {[
          { label: 'Total employees', value: kpis?.totalEmployees, tone: 'text-[#14171A]' },
          { label: 'Present today', value: kpis?.presentToday, tone: 'text-[#0F6B4E]' },
          { label: 'Currently working', value: kpis?.currentlyWorking, tone: 'text-[#1E3A5F]' },
          { label: 'Late arrivals', value: kpis?.lateArrivals, tone: 'text-[#B45309]' },
          { label: 'Absent today', value: kpis?.absentEmployees, tone: 'text-[#B91C1C]' },
        ].map((metric) => (
          <div key={metric.label} className="p-5">
            <div className="text-xs font-medium text-[#5B6470]">{metric.label}</div>
            {loading && !kpis ? (
              <div className="h-8 w-14 bg-[#EEF0F2] rounded mt-2 animate-pulse" />
            ) : (
              <div className={`font-display text-3xl font-semibold tabular-nums mt-1.5 ${metric.tone}`}>
                {metric.value ?? 0}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Empty Outlets Onboarding Card (Only when 0 outlets exist) */}
      {!loading && data && data.outletSummary.length === 0 && employee.role === 'ADMIN' ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Configure your first outlets and shifts
            </h2>
            <p className="text-sm text-[#5B6470] mt-1 max-w-xl">
              Add your restaurant locations manually in Outlets &amp; Shifts, or insert editable starter Jakarta locations and standard kitchen/service shifts.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('outlets')}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] bg-white hover:bg-[#F3F4F6] text-[#14171A] whitespace-nowrap"
            >
              Add manually
            </button>
            <button
              type="button"
              onClick={() => void handleInitStarterStructure()}
              disabled={initializing}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#14171A] hover:bg-[#262B31] text-white disabled:opacity-50 whitespace-nowrap"
            >
              {initializing ? 'Adding…' : 'Add starter outlets & shifts'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Outlet Breakdown */}
        <section className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Outlet attendance summary
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('outlets')}
              className="text-xs font-medium text-[#0F6B4E] hover:underline"
            >
              Manage outlets
            </button>
          </div>

          {loading && !data ? (
            <div className="p-6 space-y-3">
              <div className="h-4 bg-[#EEF0F2] rounded animate-pulse" />
              <div className="h-4 bg-[#EEF0F2] rounded animate-pulse w-4/5" />
            </div>
          ) : !data || data.outletSummary.length === 0 ? (
            <EmptyState
              title="No outlets registered yet"
              description="Create your first restaurant outlet with GPS coordinates and geofence radius to start scanning attendance."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                    <th className="px-5 py-3">Outlet</th>
                    <th className="px-4 py-3 text-right">Assigned</th>
                    <th className="px-4 py-3 text-right">Present</th>
                    <th className="px-4 py-3 text-right">Late</th>
                    <th className="px-5 py-3 text-right">Absent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F2]">
                  {data.outletSummary.map((o) => (
                    <tr key={o.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-[#14171A]">{o.name}</div>
                        <div className="text-xs text-[#5B6470]">
                          {o.code} · {o.city} · {o.geofenceRadiusMeters}m radius
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#14171A]">
                        {o.assigned}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#0F6B4E] font-medium">
                        {o.present}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#B45309]">
                        {o.late}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#B91C1C]">
                        {o.absent}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Attendance Activity */}
        <section className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Recent scan activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-[#0F6B4E] hover:underline"
            >
              View logs
            </button>
          </div>

          {loading && !data ? (
            <div className="p-6 space-y-3">
              <div className="h-4 bg-[#EEF0F2] rounded animate-pulse" />
              <div className="h-4 bg-[#EEF0F2] rounded animate-pulse w-3/4" />
            </div>
          ) : !data || data.recentEvents.length === 0 ? (
            <EmptyState
              title="No scan activity yet"
              description="Once employees present their QR identity cards at an outlet scanner, check-ins, check-outs, and rejections will appear here."
            />
          ) : (
            <ul className="divide-y divide-[#EEF0F2] max-h-[420px] overflow-y-auto">
              {data.recentEvents.map((ev) => (
                <li key={ev.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#14171A] truncate">
                      {ev.employeeName ?? 'Unknown QR'}
                    </div>
                    <div className="text-xs text-[#5B6470] mt-0.5 truncate">
                      {ev.outletName ?? 'Unknown outlet'} · {ev.message}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-xs font-semibold ${getStatusTextClass(ev.action)}`}>
                      {formatStatusLabel(ev.action)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#5B6470] mt-0.5">
                      {formatTime(ev.createdAt)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
