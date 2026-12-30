import { LoginScreen } from './components/LoginScreen';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Clock,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ScanLine,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { authFetch, logOut, onAuthChange, signIn } from './lib/auth-client';
import type { AppRoute, EmployeeProfile, Outlet, Shift } from './types';
import { formatRoleLabel, getInitials } from './lib/format';
import { ToastStack, type ToastMessage } from './components/UiPrimitives';
import { DashboardView } from './components/DashboardView';
import { EmployeeDashboardView } from './components/EmployeeDashboardView';
import { EmployeeQrCard } from './components/EmployeeQrCard';
import { TabletScannerView } from './components/TabletScannerView';
import { EmployeesView } from './components/EmployeesView';
import { AttendanceView } from './components/AttendanceView';
import { OutletsView, ShiftsView } from './components/ShiftsOutletsView';
import { ShiftPlannerView } from './components/ShiftPlannerView';
import { ReportsView, SettingsView } from './components/ReportsSettingsView';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Array<EmployeeProfile['role']>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN'] },
  { id: 'my-dashboard', label: 'My dashboard', icon: LayoutDashboard, roles: ['EMPLOYEE'] },
  { id: 'my-card', label: 'My QR card', icon: CreditCard, roles: ['ADMIN', 'EMPLOYEE'] },
  { id: 'scanner', label: 'QR scanner', icon: ScanLine, roles: ['ADMIN'] },
  { id: 'employees', label: 'Employees', icon: Users, roles: ['ADMIN'] },
  { id: 'attendance', label: 'Attendance', icon: Clock, roles: ['ADMIN'] },
  { id: 'shift-planner', label: 'Shift planner', icon: CalendarDays, roles: ['ADMIN', 'EMPLOYEE'] },
  { id: 'shifts', label: 'Shifts', icon: Clock, roles: ['ADMIN'] },
  { id: 'outlets', label: 'Outlets', icon: MapPin, roles: ['ADMIN'] },
  { id: 'reports', label: 'Reports', icon: BarChart3, roles: ['ADMIN'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['ADMIN'] },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Restricted tablet kiosk mode (held in memory only, never persisted in localStorage)
  const [activeKioskKey, setActiveKioskKey] = useState<string | null>(null);

  const pushToast = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadReferenceData = useCallback(async () => {
    try {
      const [oRes, sRes] = await Promise.all([
        authFetch('/api/outlets'),
        authFetch('/api/shifts'),
      ]);
      if (oRes.ok) {
        const oData = (await oRes.json()) as { outlets: Outlet[] };
        setOutlets(oData.outlets);
      }
      if (sRes.ok) {
        const sData = (await sRes.json()) as { shifts: Shift[] };
        setShifts(sData.shifts);
      }
    } catch (err) {
      console.error('Failed to load reference data:', err);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    setAuthError(null);
    try {
      const res = await authFetch('/api/me');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load employee profile.');
      }
      const emp = data.employee as EmployeeProfile;
      setEmployee(emp);
      setRoute((prev) => {
        if (emp.role === 'EMPLOYEE') {
          return prev === 'my-card' || prev === 'shift-planner' || prev === 'my-dashboard'
            ? prev
            : 'my-dashboard';
        }
        return prev === 'my-dashboard' ? 'dashboard' : prev;
      });
      if (emp.role === 'ADMIN') {
        await loadReferenceData();
      } else {
        setOutlets([]);
        setShifts([]);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
      setEmployee(null);
    } finally {
      setLoadingProfile(false);
    }
  }, [loadReferenceData]);

  useEffect(() => {
    return onAuthChange((ok) => {
      setSignedIn(ok);
      setAuthReady(true);
      if (ok) {
        void loadProfile();
      } else {
        setEmployee(null);
        setOutlets([]);
        setShifts([]);
      }
    });
  }, [loadProfile]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signIn(username, password);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await logOut();
      setActiveKioskKey(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const visibleNav = useMemo(() => {
    if (!employee) return [];
    return NAV_ITEMS.filter((item) => item.roles.includes(employee.role)).map((item) =>
      employee.role === 'EMPLOYEE' && item.id === 'shift-planner'
        ? { ...item, label: 'My schedule' }
        : item,
    );
  }, [employee]);

  const isAdmin = employee?.role === 'ADMIN';
  const activeRoute: AppRoute = useMemo(() => {
    if (!employee) return 'dashboard';
    const allowed = new Set(visibleNav.map((n) => n.id));
    if (allowed.has(route)) return route;
    return employee.role === 'ADMIN' ? 'dashboard' : 'my-dashboard';
  }, [employee, visibleNav, route]);

  // --- Dedicated Tablet Kiosk Mode (No Staff Login Needed) ---
  if (activeKioskKey && !employee) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] flex flex-col">
        <header className="h-14 bg-[#14171A] text-white px-6 flex items-center justify-between">
          <div className="font-display text-base font-semibold tracking-[0.16em]">BONMANCHE</div>
          <div className="text-xs text-white/70">Dedicated outlet scanner mode</div>
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <TabletScannerView
            employee={null}
            outlets={[]}
            kioskKey={activeKioskKey}
            onClearKioskKey={() => setActiveKioskKey(null)}
            onToast={pushToast}
          />
        </main>
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // --- Loading Splash ---
  if (!authReady || (signedIn && loadingProfile && !employee)) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] flex flex-col items-center justify-center p-6">
        <div className="font-display text-xl font-semibold tracking-[0.18em] text-[#14171A]">
          BONMANCHE
        </div>
        <p className="text-xs text-[#5B6470] mt-2">Loading workspace…</p>
      </div>
    );
  }

  // --- Sign-In Gate ---
  if (!signedIn || !employee) {
    return (
      <>
        <LoginScreen
          email={username}
          password={password}
          onEmail={setUsername}
          onPassword={setPassword}
          onSubmit={() => void handleSignIn()}
          busy={signingIn}
          error={authError}
          onSignOut={signedIn && !employee ? () => void handleSignOut() : undefined}
          onKiosk={setActiveKioskKey}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // --- Authenticated Workspace Shell ---
  const mobileQuickTabs = visibleNav.slice(0, 3);

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-white border-r border-[#E5E7EB] sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-[#E5E7EB]">
          <div className="flex items-center gap-2">
            <img src="/icons/icon-192.png" alt="" className="w-8 h-8 rounded-lg shrink-0" />
            <span className="font-display text-lg font-semibold tracking-[0.14em] text-[#14171A]">
              BONMANCHE
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto" aria-label="Primary navigation">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F6B4E]/10 text-[#0F6B4E]'
                    : 'text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E7EB]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#14171A] text-white flex items-center justify-center text-xs font-semibold shrink-0">
              {getInitials(employee.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-[#14171A] truncate">
                {employee.fullName}
              </div>
              <div className="text-[11px] text-[#5B6470] truncate">
                {formatRoleLabel(employee.role)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-3 w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[#E5E7EB] text-xs font-medium text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar (compact 56px) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-[#E5E7EB] px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <img src="/icons/icon-192.png" alt="" className="w-8 h-8 rounded-lg shrink-0" />
            <span className="font-display text-base font-semibold tracking-[0.14em] text-[#14171A] whitespace-nowrap">
              BONMANCHE
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#14171A]"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen ? (
          <div className="lg:hidden fixed inset-0 z-40 bg-[#14171A]/40" onClick={() => setMobileMenuOpen(false)}>
            <div
              className="absolute right-0 top-0 bottom-0 w-72 bg-white border-l border-[#E5E7EB] flex flex-col p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
                <div>
                  <div className="text-sm font-semibold text-[#14171A]">{employee.fullName}</div>
                  <div className="text-xs text-[#5B6470]">
                    {employee.employeeCode} · {formatRoleLabel(employee.role)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-[#5B6470]"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 py-3 space-y-1 overflow-y-auto">
                {visibleNav.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setRoute(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        active ? 'bg-[#0F6B4E]/10 text-[#0F6B4E]' : 'text-[#5B6470]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-[#E5E7EB] text-xs font-medium text-[#14171A]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          </div>
        ) : null}

        {/* Active View Viewport (strictly protected by role) */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {isAdmin && activeRoute === 'dashboard' && (
            <DashboardView
              employee={employee}
              onNavigate={setRoute}
              onRefreshOutlets={loadReferenceData}
              onToast={pushToast}
            />
          )}
          {!isAdmin && activeRoute === 'my-dashboard' && (
            <EmployeeDashboardView
              employee={employee}
              onNavigate={setRoute}
              onProfileUpdated={loadProfile}
              onToast={pushToast}
            />
          )}
          {activeRoute === 'my-card' && (
            <EmployeeQrCard employee={employee} onToast={pushToast} />
          )}
          {isAdmin && activeRoute === 'scanner' && (
            <TabletScannerView
              employee={employee}
              outlets={outlets}
              kioskKey={null}
              onToast={pushToast}
            />
          )}
          {isAdmin && activeRoute === 'employees' && (
            <EmployeesView
              currentUser={employee}
              outlets={outlets}
              shifts={shifts}
              onToast={pushToast}
            />
          )}
          {isAdmin && activeRoute === 'attendance' && (
            <AttendanceView
              currentUser={employee}
              outlets={outlets}
              onToast={pushToast}
            />
          )}
          {activeRoute === 'shift-planner' && (
            <ShiftPlannerView
              currentUser={employee}
              outlets={outlets}
              shifts={shifts}
              onToast={pushToast}
            />
          )}
          {isAdmin && activeRoute === 'shifts' && (
            <ShiftsView
              currentUser={employee}
              shifts={shifts}
              onReloadShifts={loadReferenceData}
              onToast={pushToast}
            />
          )}
          {isAdmin && activeRoute === 'outlets' && (
            <OutletsView
              currentUser={employee}
              outlets={outlets}
              onReloadOutlets={loadReferenceData}
              onToast={pushToast}
            />
          )}
          {isAdmin && activeRoute === 'reports' && (
            <ReportsView
              currentUser={employee}
              outlets={outlets}
              onToast={pushToast}
            />
          )}
          {isAdmin && activeRoute === 'settings' && (
            <SettingsView currentUser={employee} onToast={pushToast} />
          )}
        </main>

        {/* Compact Mobile Bottom Thumb Navigation (only when >1 tab allowed) */}
        {visibleNav.length > 1 ? (
          <nav
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] grid grid-flow-col auto-cols-fr"
            aria-label="Mobile quick navigation"
          >
            {mobileQuickTabs.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoute(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${
                    active ? 'text-[#0F6B4E]' : 'text-[#5B6470]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        ) : null}
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
