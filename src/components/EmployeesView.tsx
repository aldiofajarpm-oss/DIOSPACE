import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch, toEmail } from '../lib/auth-client';
import type {
  EmployeeProfile,
  EmployeeRow,
  EmploymentStatus,
  Outlet,
  Shift,
  UserRole,
} from '../types';
import {
  formatDate,
  formatRoleLabel,
  formatStatusLabel,
  getInitials,
  todayIsoDate,
} from '../lib/format';
import { EmptyState, Modal, PageHeader, SkeletonTableRows, StatusText } from './UiPrimitives';

interface EmployeeFormState {
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  role: UserRole;
  outletId: string;
  shiftId: string;
  employmentStatus: EmploymentStatus;
  hireDate: string;
}

const DEPARTMENTS = ['Kitchen', 'Service', 'Bar', 'Pastry', 'Management', 'Operations'];

export function EmployeesView({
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
  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [outletFilter, setOutletFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [cardPreview, setCardPreview] = useState<EmployeeRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [password, setPassword] = useState('');
  const [form, setForm] = useState<EmployeeFormState>({
    employeeCode: '',
    fullName: '',
    email: '',
    phone: '',
    position: '',
    department: 'Service',
    role: 'EMPLOYEE',
    outletId: '',
    shiftId: '',
    employmentStatus: 'ACTIVE',
    hireDate: todayIsoDate(),
  });

  const canManage = currentUser.role === 'ADMIN';
  const canDelete = currentUser.role === 'ADMIN';

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (outletFilter) qs.set('outletId', outletFilter);
      if (statusFilter) qs.set('status', statusFilter);
      const res = await authFetch(`/api/employees?${qs.toString()}`);
      if (!res.ok) throw new Error('Failed to load employees.');
      const data = (await res.json()) as { employees: EmployeeRow[] };
      setRows(data.employees);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load employees.');
    } finally {
      setLoading(false);
    }
  }, [search, outletFilter, statusFilter, onToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadEmployees(), 180);
    return () => window.clearTimeout(timer);
  }, [loadEmployees]);

  const openCreate = () => {
    setEditing(null);
    setPassword('');
    const nextIdx = rows.length + 1;
    setForm({
      employeeCode: `BM-${String(nextIdx).padStart(3, '0')}`,
      fullName: '',
      email: '',
      phone: '',
      position: '',
      department: 'Service',
      role: 'EMPLOYEE',
      outletId: outlets[0] ? String(outlets[0].id) : '',
      shiftId: shifts[0] ? String(shifts[0].id) : '',
      employmentStatus: 'ACTIVE',
      hireDate: todayIsoDate(),
    });
    setModalOpen(true);
  };

  const openEdit = (row: EmployeeRow) => {
    setEditing(row);
    setPassword('');
    setForm({
      employeeCode: row.employeeCode,
      fullName: row.fullName,
      email: row.email,
      phone: row.phone ?? '',
      position: row.position,
      department: row.department,
      role: row.role,
      outletId: row.outletId ? String(row.outletId) : '',
      shiftId: row.shiftId ? String(row.shiftId) : '',
      employmentStatus: row.employmentStatus,
      hireDate: row.hireDate,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        employeeCode: form.employeeCode.trim(),
        fullName: form.fullName.trim(),
        email: toEmail(form.email),
        ...(password ? { password } : {}),
        phone: form.phone.trim() || null,
        position: form.position.trim(),
        department: form.department,
        role: form.role,
        outletId: form.outletId ? Number(form.outletId) : null,
        shiftId: form.shiftId ? Number(form.shiftId) : null,
        employmentStatus: form.employmentStatus,
        hireDate: form.hireDate,
      };
      const res = await authFetch(
        editing ? `/api/employees/${editing.id}` : '/api/employees',
        {
          method: editing ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save employee.');
      onToast('success', editing ? 'Employee updated.' : 'Employee created.');
      setModalOpen(false);
      await loadEmployees();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: EmployeeRow) => {
    if (!window.confirm(`Remove ${row.fullName} (${row.employeeCode}) from the directory?`)) return;
    try {
      const res = await authFetch(`/api/employees/${row.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      onToast('success', `${row.fullName} removed.`);
      await loadEmployees();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Employees"
        subtitle="Manage team directory, role permissions, outlet assignments, and shift schedules"
        actions={
          canManage ? (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add employee
            </button>
          ) : null
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#5B6470] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, email, or position…"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4E]/30"
          />
        </div>
        <select
          value={outletFilter}
          onChange={(e) => setOutletFilter(e.target.value)}
          aria-label="Filter by outlet"
          className="px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white text-[#14171A]"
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
          className="px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white text-[#14171A]"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PROBATION">Probation</option>
          <option value="ON_LEAVE">On leave</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Directory Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#FAFAFB] text-xs font-medium text-[#5B6470]">
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Role &amp; Dept</th>
                <th className="px-4 py-3">Outlet</th>
                <th className="px-4 py-3">Shift</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F2]">
              {loading ? (
                <SkeletonTableRows rows={5} cols={6} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      title="No employees found"
                      description="Adjust your search filters or add your first restaurant team member to issue their digital QR identity pass."
                      action={
                        canManage ? (
                          <button
                            type="button"
                            onClick={openCreate}
                            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] text-white"
                          >
                            Add employee
                          </button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#14171A]">{row.fullName}</div>
                      <div className="text-xs text-[#5B6470]">
                        <span className="font-mono tabular-nums">{row.employeeCode}</span> · {row.position}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-[#14171A]">{formatRoleLabel(row.role)}</div>
                      <div className="text-xs text-[#5B6470]">{row.department}</div>
                    </td>
                    <td className="px-4 py-3.5 text-[#14171A]">
                      {row.outletName ?? <span className="text-[#5B6470]">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3.5">
                      {row.shiftName ? (
                        <div>
                          <div className="text-[#14171A]">{row.shiftName}</div>
                          <div className="text-xs font-mono tabular-nums text-[#5B6470]">
                            {row.shiftStart}–{row.shiftEnd}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#5B6470]">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusText status={row.employmentStatus} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCardPreview(row)}
                          className="p-2 rounded-md text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6]"
                          title="View identity card"
                          aria-label={`View identity card for ${row.fullName}`}
                        >
                          <CreditCard className="w-4 h-4" />
                        </button>
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="p-2 rounded-md text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6]"
                            title="Edit employee"
                            aria-label={`Edit ${row.fullName}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        ) : null}
                        {canDelete && row.id !== currentUser.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDelete(row)}
                            className="p-2 rounded-md text-[#5B6470] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                            title="Delete employee"
                            aria-label={`Delete ${row.fullName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Employee Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit employee' : 'Add employee'}
        subtitle="Each employee signs in with this email and password."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Employee ID</span>
            <input
              required
              value={form.employeeCode}
              onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
              placeholder="BM-001"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Full name</span>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
              placeholder="Raka Pratama"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#5B6470]">Email</span>
            <input
              required
              type="email"
              autoCapitalize="none"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
              placeholder="nama@bonmanche.id"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#5B6470]">
              {editing ? 'New password (leave empty to keep)' : 'Initial password'}
            </span>
            <input
              required={!editing}
              type="password"
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
              placeholder="At least 8 characters"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Position</span>
            <input
              required
              value={form.position}
              onChange={(e) => setForm({ ...form, position: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
              placeholder="Sous Chef"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Department</span>
            <select
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Access role</span>
            <select
              value={form.role}
              disabled={editing?.id === currentUser.id}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white disabled:bg-[#F3F4F6] disabled:text-[#5B6470]"
            >
              <option value="EMPLOYEE">Employee</option>
              <option value="ADMIN">Administrator</option>
            </select>
            {editing?.id === currentUser.id ? (
              <span className="block text-[11px] text-[#5B6470] mt-1">
                You cannot change your own role.
              </span>
            ) : null}
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Employment status</span>
            <select
              value={form.employmentStatus}
              onChange={(e) =>
                setForm({ ...form, employmentStatus: e.target.value as EmploymentStatus })
              }
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              <option value="ACTIVE">Active</option>
              <option value="PROBATION">Probation</option>
              <option value="ON_LEAVE">On leave</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Assigned outlet</span>
            <select
              value={form.outletId}
              onChange={(e) => setForm({ ...form, outletId: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              <option value="">Unassigned</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Assigned shift</span>
            <select
              value={form.shiftId}
              onChange={(e) => setForm({ ...form, shiftId: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white"
            >
              <option value="">Unassigned</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.startTime}–{s.endTime})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Phone (optional)</span>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#D8DCE2]"
              placeholder="+62 812..."
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#5B6470]">Hire date</span>
            <input
              required
              type="date"
              value={form.hireDate}
              onChange={(e) => setForm({ ...form, hireDate: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D8DCE2]"
            />
          </label>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] text-[#14171A] hover:bg-[#F3F4F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white disabled:opacity-50"
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create employee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Digital Identity Pass Preview (No Live QR Issued for Other Employees) */}
      <Modal
        open={Boolean(cardPreview)}
        title="Employee identity card"
        subtitle="For security, rotating QR tokens are only issued to the authenticated cardholder's own device."
        onClose={() => setCardPreview(null)}
        maxWidth="max-w-md"
      >
        {cardPreview ? (
          <div className="rounded-xl bg-[#14171A] text-white p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-display text-sm font-semibold tracking-[0.16em]">BONMANCHE</div>
                <div className="text-[11px] text-white/60 mt-0.5">Staff identity record</div>
              </div>
              <div className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-xs font-semibold">
                {getInitials(cardPreview.fullName)}
              </div>
            </div>
            <div>
              <div className="font-display text-xl font-semibold">{cardPreview.fullName}</div>
              <div className="text-sm text-white/80 mt-0.5">{cardPreview.position}</div>
              <div className="text-xs text-white/60 mt-1">
                <span className="font-mono text-white/85">{cardPreview.employeeCode}</span> ·{' '}
                {cardPreview.department} · {formatStatusLabel(cardPreview.employmentStatus)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
              <div>
                <div className="text-white/55">Outlet</div>
                <div className="text-white mt-0.5">{cardPreview.outletName ?? 'Unassigned'}</div>
              </div>
              <div>
                <div className="text-white/55">Shift</div>
                <div className="text-white mt-0.5">
                  {cardPreview.shiftName
                    ? `${cardPreview.shiftName} (${cardPreview.shiftStart})`
                    : 'Unassigned'}
                </div>
              </div>
              <div>
                <div className="text-white/55">Email</div>
                <div className="text-white mt-0.5 truncate">{cardPreview.email}</div>
              </div>
              <div>
                <div className="text-white/55">Hire date</div>
                <div className="text-white font-mono tabular-nums mt-0.5">
                  {formatDate(cardPreview.hireDate)}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
