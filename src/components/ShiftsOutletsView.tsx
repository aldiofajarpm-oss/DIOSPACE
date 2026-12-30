import { useCallback, useEffect, useState } from 'react';
import { Copy, LocateFixed, Pencil, Plus, TabletSmartphone, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type { EmployeeProfile, Outlet, ScannerDevice, Shift } from '../types';
import { formatDate } from '../lib/format';
import { EmptyState, Modal, PageHeader } from './UiPrimitives';

export function ShiftsView({
  currentUser,
  shifts,
  onReloadShifts,
  onToast,
}: {
  currentUser: EmployeeProfile;
  shifts: Shift[];
  onReloadShifts: () => Promise<void>;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const canEdit = currentUser.role === 'ADMIN';
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    startTime: '09:00',
    endTime: '17:00',
    gracePeriodMinutes: 10,
    earlyDepartureThresholdMinutes: 15,
    isOvernight: false,
    isActive: true,
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      startTime: '09:00',
      endTime: '17:00',
      gracePeriodMinutes: 10,
      earlyDepartureThresholdMinutes: 15,
      isOvernight: false,
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (s: Shift) => {
    setEditing(s);
    setForm({
      code: s.code,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      gracePeriodMinutes: s.gracePeriodMinutes,
      earlyDepartureThresholdMinutes: s.earlyDepartureThresholdMinutes,
      isOvernight: s.isOvernight,
      isActive: s.isActive,
    });
    setModalOpen(true);
  };

  const submitShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch(editing ? `/api/shifts/${editing.id}` : '/api/shifts', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...form,
          gracePeriodMinutes: Number(form.gracePeriodMinutes),
          earlyDepartureThresholdMinutes: Number(form.earlyDepartureThresholdMinutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save shift.');
      onToast('success', editing ? 'Shift updated.' : 'Shift created.');
      setModalOpen(false);
      await onReloadShifts();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const deleteShift = async (s: Shift) => {
    if (!window.confirm(`Delete shift "${s.name}"?`)) return;
    try {
      const res = await authFetch(`/api/shifts/${s.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      onToast('success', 'Shift deleted.');
      await onReloadShifts();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Shift management"
        subtitle="Configure working hours, grace periods, and early-departure detection rules"
        actions={
          canEdit ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add shift
            </button>
          ) : null
        }
      />

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        {shifts.length === 0 ? (
          <EmptyState
            title="No shift schedules yet"
            description="Add shifts (for example Morning Prep, Lunch Service, Dinner Service) so late arrivals and early check-outs are calculated automatically."
            action={
              canEdit ? (
                <button
                  type="button"
                  onClick={openCreate}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] text-white"
                >
                  Create first shift
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                  <th className="px-5 py-3">Shift name</th>
                  <th className="px-4 py-3">Hours</th>
                  <th className="px-4 py-3 text-right">Grace period</th>
                  <th className="px-4 py-3 text-right">Early-out threshold</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2]">
                {shifts.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#14171A]">{s.name}</div>
                      <div className="text-xs font-mono text-[#5B6470]">
                        {s.code} {s.isOvernight ? '· Overnight' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-[#14171A]">
                      {s.startTime} – {s.endTime}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#5B6470]">
                      {s.gracePeriodMinutes} min
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#5B6470]">
                      {s.earlyDepartureThresholdMinutes} min
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium">
                      <span className={s.isActive ? 'text-[#0F6B4E]' : 'text-[#5B6470]'}>
                        {s.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {canEdit ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            className="p-2 rounded-md text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6]"
                            aria-label={`Edit ${s.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteShift(s)}
                            className="p-2 rounded-md text-[#5B6470] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                            aria-label={`Delete ${s.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editing ? 'Edit shift' : 'Add shift'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitShift} className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Code</span>
            <input
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="SH-DIN"
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Shift name</span>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Dinner Service"
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Start time</span>
            <input
              required
              type="time"
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">End time</span>
            <input
              required
              type="time"
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Grace period (min)</span>
            <input
              required
              type="number"
              min={0}
              max={120}
              value={form.gracePeriodMinutes}
              onChange={(e) =>
                setForm({ ...form, gracePeriodMinutes: Number(e.target.value) })
              }
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Early-out threshold (min)</span>
            <input
              required
              type="number"
              min={0}
              max={180}
              value={form.earlyDepartureThresholdMinutes}
              onChange={(e) =>
                setForm({ ...form, earlyDepartureThresholdMinutes: Number(e.target.value) })
              }
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="col-span-2 flex items-center gap-2 text-sm text-[#14171A]">
            <input
              type="checkbox"
              checked={form.isOvernight}
              onChange={(e) => setForm({ ...form, isOvernight: e.target.checked })}
              className="rounded border-[#D8DCE2]"
            />
            Overnight shift (crosses midnight)
          </label>
          <div className="col-span-2 flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] text-white disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save shift'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function OutletsView({
  currentUser,
  outlets,
  onReloadOutlets,
  onToast,
}: {
  currentUser: EmployeeProfile;
  outlets: Outlet[];
  onReloadOutlets: () => Promise<void>;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const isAdmin = currentUser.role === 'ADMIN';
  const canManageDevices = currentUser.role === 'ADMIN';
  const [devices, setDevices] = useState<ScannerDevice[]>([]);
  const [outletModalOpen, setOutletModalOpen] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [newlyIssuedKey, setNewlyIssuedKey] = useState<{ code: string; key: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [outletForm, setOutletForm] = useState({
    code: '',
    name: '',
    address: '',
    city: 'Kota Bekasi, Jawa Barat 17421',
    timezone: 'Asia/Jakarta',
    latitude: -6.272058,
    longitude: 106.937461,
    geofenceRadiusMeters: 150,
    isActive: true,
  });

  const [deviceForm, setDeviceForm] = useState({
    deviceCode: '',
    name: '',
    outletId: outlets[0] ? String(outlets[0].id) : '',
  });

  const loadDevices = useCallback(async () => {
    try {
      const res = await authFetch('/api/scanner-devices');
      if (!res.ok) return;
      const data = (await res.json()) as { devices: ScannerDevice[] };
      setDevices(data.devices);
    } catch {
      // Ignore if role cannot list
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  const useCurrentGps = () => {
    if (!navigator.geolocation) {
      onToast('error', 'Geolocation unavailable on this device.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOutletForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
        onToast('success', 'Current GPS coordinates filled.');
      },
      () => onToast('error', 'Could not read GPS location.'),
    );
  };

  const submitOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch(
        editingOutlet ? `/api/outlets/${editingOutlet.id}` : '/api/outlets',
        {
          method: editingOutlet ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...outletForm,
            latitude: Number(outletForm.latitude),
            longitude: Number(outletForm.longitude),
            geofenceRadiusMeters: Number(outletForm.geofenceRadiusMeters),
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save outlet.');
      onToast('success', editingOutlet ? 'Outlet updated.' : 'Outlet created.');
      setOutletModalOpen(false);
      await onReloadOutlets();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const registerDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/scanner-devices', {
        method: 'POST',
        body: JSON.stringify({
          deviceCode: deviceForm.deviceCode.trim(),
          name: deviceForm.name.trim(),
          outletId: Number(deviceForm.outletId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed.');
      setNewlyIssuedKey({ code: data.device.deviceCode, key: data.deviceKey });
      setDeviceModalOpen(false);
      onToast('success', 'Scanner device registered. Copy the device key now.');
      await loadDevices();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSaving(false);
    }
  };

  const toggleDeviceActive = async (d: ScannerDevice) => {
    try {
      const res = await authFetch(`/api/scanner-devices/${d.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !d.isActive }),
      });
      if (!res.ok) throw new Error('Update failed.');
      await loadDevices();
      onToast('success', `${d.name} ${d.isActive ? 'disabled' : 'enabled'}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const deleteOutlet = async (o: Outlet) => {
    if (!window.confirm(`Delete outlet "${o.name}"? Outlets with attendance history cannot be deleted.`)) return;
    try {
      const res = await authFetch(`/api/outlets/${o.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      onToast('success', `${o.name} deleted.`);
      await onReloadOutlets();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const deleteDevice = async (d: ScannerDevice) => {
    if (!window.confirm(`Revoke and delete scanner device "${d.name}" (${d.deviceCode})?`)) return;
    try {
      const res = await authFetch(`/api/scanner-devices/${d.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      onToast('success', `${d.name} removed.`);
      await loadDevices();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Outlets & scanner devices"
        subtitle="Restaurant locations, GPS geofence boundaries, and registered kiosk tablet scanners"
        actions={
          <>
            {canManageDevices && outlets.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setDeviceForm({
                    deviceCode: `TAB-${String(devices.length + 1).padStart(2, '0')}`,
                    name: '',
                    outletId: String(outlets[0].id),
                  });
                  setDeviceModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] bg-white hover:bg-[#F3F4F6] text-[#14171A] whitespace-nowrap"
              >
                <TabletSmartphone className="w-3.5 h-3.5" />
                Register scanner
              </button>
            ) : null}
            {isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setEditingOutlet(null);
                  setOutletForm({
                    code: '',
                    name: '',
                    address: '',
                    city: 'Kota Bekasi, Jawa Barat 17421',
                    timezone: 'Asia/Jakarta',
                    latitude: -6.272058,
                    longitude: 106.937461,
                    geofenceRadiusMeters: 150,
                    isActive: true,
                  });
                  setOutletModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add outlet
              </button>
            ) : null}
          </>
        }
      />

      {newlyIssuedKey ? (
        <div className="bg-white border border-[#0F6B4E]/40 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#14171A]">
              Device key for {newlyIssuedKey.code} (shown once)
            </div>
            <p className="text-xs text-[#5B6470] mt-0.5">
              Enter this key on the outlet tablet under Tablet Kiosk Mode. Only its SHA-256 hash is stored on the server.
            </p>
            <div className="mt-2 font-mono text-xs bg-[#F6F7F8] border border-[#E5E7EB] px-3 py-2 rounded-md break-all select-all">
              {newlyIssuedKey.key}
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(newlyIssuedKey.key);
                onToast('success', 'Device key copied.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#14171A] text-white"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy key
            </button>
            <button
              type="button"
              onClick={() => setNewlyIssuedKey(null)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2]"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}

      {/* Outlets Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB]">
          <h2 className="font-display text-base font-semibold text-[#14171A]">Outlet locations</h2>
        </div>
        {outlets.length === 0 ? (
          <EmptyState
            title="No outlets created"
            description="Add restaurant branches with GPS coordinates and allowed geofence radius."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                  <th className="px-5 py-3">Outlet</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3 text-right">Geofence</th>
                  <th className="px-4 py-3">Timezone</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2]">
                {outlets.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#14171A]">{o.name}</div>
                      <div className="text-xs text-[#5B6470]">
                        <span className="font-mono">{o.code}</span> · {o.address}, {o.city}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-xs text-[#5B6470]">
                      {o.latitude.toFixed(5)}, {o.longitude.toFixed(5)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#14171A]">
                      {o.geofenceRadiusMeters}m
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5B6470]">{o.timezone}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {isAdmin ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOutlet(o);
                              setOutletForm({
                                code: o.code,
                                name: o.name,
                                address: o.address,
                                city: o.city,
                                timezone: o.timezone,
                                latitude: o.latitude,
                                longitude: o.longitude,
                                geofenceRadiusMeters: o.geofenceRadiusMeters,
                                isActive: o.isActive,
                              });
                              setOutletModalOpen(true);
                            }}
                            className="p-2 rounded-md text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6]"
                            aria-label={`Edit ${o.name}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteOutlet(o)}
                            className="p-2 rounded-md text-[#5B6470] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                            aria-label={`Delete ${o.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Registered Scanner Devices */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB]">
          <h2 className="font-display text-base font-semibold text-[#14171A]">
            Registered tablet scanners
          </h2>
        </div>
        {devices.length === 0 ? (
          <EmptyState
            title="No scanner devices registered"
            description="Register dedicated outlet tablets to generate a restricted scanner key that can only validate QR attendance scans."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                  <th className="px-5 py-3">Device</th>
                  <th className="px-4 py-3">Assigned outlet</th>
                  <th className="px-4 py-3">Last activity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F2]">
                {devices.map((d) => (
                  <tr key={d.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#14171A]">{d.name}</div>
                      <div className="text-xs font-mono text-[#5B6470]">{d.deviceCode}</div>
                    </td>
                    <td className="px-4 py-3.5 text-[#14171A]">{d.outletName}</td>
                    <td className="px-4 py-3.5 text-xs font-mono tabular-nums text-[#5B6470]">
                      {d.lastSeenAt ? formatDate(d.lastSeenAt) : 'Never used'}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium">
                      <span className={d.isActive ? 'text-[#0F6B4E]' : 'text-[#B91C1C]'}>
                        {d.isActive ? 'Active' : 'Revoked'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        {canManageDevices ? (
                          <button
                            type="button"
                            onClick={() => void toggleDeviceActive(d)}
                            className="text-xs font-medium text-[#5B6470] hover:text-[#14171A] underline"
                          >
                            {d.isActive ? 'Disable' : 'Enable'}
                          </button>
                        ) : null}
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => void deleteDevice(d)}
                            className="p-1.5 rounded-md text-[#5B6470] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                            aria-label={`Delete ${d.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Outlet Modal */}
      <Modal
        open={outletModalOpen}
        title={editingOutlet ? 'Edit outlet' : 'Add outlet'}
        onClose={() => setOutletModalOpen(false)}
      >
        <form onSubmit={submitOutlet} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Outlet code</span>
            <input
              required
              value={outletForm.code}
              onChange={(e) => setOutletForm({ ...outletForm, code: e.target.value })}
              placeholder="BON-JKR"
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Outlet name</span>
            <input
              required
              value={outletForm.name}
              onChange={(e) => setOutletForm({ ...outletForm, name: e.target.value })}
              placeholder="BONMANCHE AUTODETAILING"
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#5B6470]">Street address</span>
            <input
              required
              value={outletForm.address}
              onChange={(e) => setOutletForm({ ...outletForm, address: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">City</span>
            <input
              required
              value={outletForm.city}
              onChange={(e) => setOutletForm({ ...outletForm, city: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Geofence radius (meters)</span>
            <input
              required
              type="number"
              min={15}
              max={5000}
              value={outletForm.geofenceRadiusMeters}
              onChange={(e) =>
                setOutletForm({ ...outletForm, geofenceRadiusMeters: Number(e.target.value) })
              }
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Latitude</span>
            <input
              required
              type="number"
              step="any"
              value={outletForm.latitude}
              onChange={(e) =>
                setOutletForm({ ...outletForm, latitude: Number(e.target.value) })
              }
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Longitude</span>
            <input
              required
              type="number"
              step="any"
              value={outletForm.longitude}
              onChange={(e) =>
                setOutletForm({ ...outletForm, longitude: Number(e.target.value) })
              }
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <div className="sm:col-span-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={useCurrentGps}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F6B4E] hover:underline"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Use my current GPS coordinates
            </button>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setOutletModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] text-white disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save outlet'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Register Scanner Device Modal */}
      <Modal
        open={deviceModalOpen}
        title="Register scanner tablet"
        subtitle="Generates a restricted API key bound exclusively to one outlet."
        onClose={() => setDeviceModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={registerDevice} className="space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Device code</span>
            <input
              required
              value={deviceForm.deviceCode}
              onChange={(e) => setDeviceForm({ ...deviceForm, deviceCode: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Device label</span>
            <input
              required
              value={deviceForm.name}
              onChange={(e) => setDeviceForm({ ...deviceForm, name: e.target.value })}
              placeholder="Front Host Tablet"
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Assigned outlet</span>
            <select
              required
              value={deviceForm.outletId}
              onChange={(e) => setDeviceForm({ ...deviceForm, outletId: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setDeviceModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] text-white disabled:opacity-50"
            >
              {saving ? 'Registering…' : 'Issue device key'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
