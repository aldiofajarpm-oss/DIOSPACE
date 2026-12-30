import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, RefreshCw, ShieldCheck } from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type { AttendanceRecord, EmployeeProfile } from '../types';
import {
  formatDate,
  formatDurationMinutes,
  formatShortTime,
  formatStatusLabel,
  getInitials,
} from '../lib/format';
import { StatusText } from './UiPrimitives';

interface QrTokenResponse {
  qrPayload: string;
  tokenRef: string;
  issuedAt: string;
  expiresAt: string;
  serverTime: string;
  ttlSeconds: number;
}

interface ScanFeedbackBanner {
  action: string;
  message: string;
  createdAt: string;
}

export function EmployeeQrCard({
  employee,
  onToast,
}: {
  employee: EmployeeProfile;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [tokenInfo, setTokenInfo] = useState<QrTokenResponse | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(30);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [loadingQr, setLoadingQr] = useState<boolean>(true);
  const [qrError, setQrError] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<ScanFeedbackBanner | null>(null);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);

  const fetchingRef = useRef(false);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await authFetch('/api/my-attendance');
      if (!res.ok) throw new Error('Failed to load attendance history.');
      const data = (await res.json()) as { records: AttendanceRecord[] };
      setHistory(data.records);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const fetchNewToken = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    setLoadingQr(true);
    setQrError(null);
    try {
      const res = await authFetch('/api/qr/generate', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) {
          setTokenInfo(null);
          setQrDataUrl('');
        }
        throw new Error(data.error || 'Unable to issue dynamic QR code.');
      }
      const typed = data as QrTokenResponse;
      const offset = new Date(typed.serverTime).getTime() - Date.now();
      setClockOffsetMs(offset);
      setTokenInfo(typed);

      const url = await QRCode.toDataURL(typed.qrPayload, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#14171A',
          light: '#FFFFFF',
        },
      });
      setQrDataUrl(url);
      const secsLeft = Math.max(
        0,
        Math.ceil((new Date(typed.expiresAt).getTime() - (Date.now() + offset)) / 1000),
      );
      setRemainingSeconds(secsLeft);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate QR code.';
      setQrError(msg);
    } finally {
      setLoadingQr(false);
      fetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    void fetchNewToken();
    void loadHistory();
  }, [fetchNewToken, loadHistory]);

  // Countdown tick + auto-refresh when token expires
  useEffect(() => {
    if (!tokenInfo) return;
    const expiresMs = new Date(tokenInfo.expiresAt).getTime();

    const interval = window.setInterval(() => {
      const serverNowEstimate = Date.now() + clockOffsetMs;
      const left = Math.max(0, Math.ceil((expiresMs - serverNowEstimate) / 1000));
      setRemainingSeconds(left);
      if (left <= 0 && !fetchingRef.current) {
        void fetchNewToken();
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [tokenInfo, clockOffsetMs, fetchNewToken]);

  // Poll token status so card immediately confirms scan & rotates to a fresh token
  useEffect(() => {
    if (!tokenInfo) return;
    const tokenRef = tokenInfo.tokenRef;

    const poll = window.setInterval(async () => {
      try {
        const res = await authFetch(`/api/qr/status/${encodeURIComponent(tokenRef)}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          status: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED' | 'NOT_FOUND';
          lastEvent: ScanFeedbackBanner | null;
        };
        if (data.status === 'USED') {
          if (data.lastEvent) {
            setScanFeedback(data.lastEvent);
            onToast(
              'success',
              `${formatStatusLabel(data.lastEvent.action)} confirmed.`,
            );
          }
          void loadHistory();
          void fetchNewToken();
        } else if (data.status === 'REVOKED' || data.status === 'EXPIRED') {
          void fetchNewToken();
        }
      } catch {
        // Silent retry on next interval
      }
    }, 2500);

    return () => window.clearInterval(poll);
  }, [tokenInfo, fetchNewToken, loadHistory, onToast]);

  const ttl = tokenInfo?.ttlSeconds ?? 30;
  const progress = Math.max(0, Math.min(1, remainingSeconds / ttl));
  const ringRadius = 17;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset = ringCircumference * (1 - progress);
  const isExpiringSoon = remainingSeconds <= 7;

  const latestRecord = history[0] ?? null;
  const currentlyCheckedIn = latestRecord ? !latestRecord.checkOutAt : false;

  const copyPayloadForTest = async () => {
    if (!tokenInfo?.qrPayload) return;
    try {
      await navigator.clipboard.writeText(tokenInfo.qrPayload);
      onToast('success', 'Active QR token copied for scanner testing.');
    } catch {
      onToast('error', 'Could not copy token to clipboard.');
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Premium Architectural Digital QR Identity Card (Zero Photos) */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        <div className="relative overflow-hidden rounded-2xl bg-[#14171A] text-white shadow-xl border border-[#262B31]">
          {/* Subtle architectural SVG line accent */}
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full opacity-[0.07] pointer-events-none"
            viewBox="0 0 400 620"
            preserveAspectRatio="none"
          >
            <circle cx="340" cy="40" r="140" fill="none" stroke="white" strokeWidth="1" />
            <circle cx="340" cy="40" r="190" fill="none" stroke="white" strokeWidth="0.7" />
            <line x1="0" y1="210" x2="400" y2="155" stroke="white" strokeWidth="0.7" />
            <line x1="0" y1="540" x2="400" y2="540" stroke="white" strokeWidth="0.7" />
          </svg>

          <div className="relative p-6 sm:p-7 flex flex-col gap-6">
            {/* Brand mark & status */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-display text-lg font-semibold tracking-[0.16em] text-white">
                  BONMANCHE
                </div>
                <p className="text-xs text-white/60 mt-0.5">
                  Staff identity pass
                </p>
              </div>
              <div className="w-11 h-11 rounded-full border border-white/20 bg-white/5 flex items-center justify-center font-display text-sm font-semibold tracking-wider text-white">
                {getInitials(employee.fullName)}
              </div>
            </div>

            {/* Identity Details */}
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white leading-tight">
                {employee.fullName}
              </h2>
              <p className="text-sm text-white/80">{employee.position}</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/60 pt-1">
                <span className="font-mono tabular-nums text-white/85">
                  {employee.employeeCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>{employee.outletName ?? 'Unassigned outlet'}</span>
                <span aria-hidden="true">·</span>
                <span>{formatStatusLabel(employee.employmentStatus)}</span>
              </div>
            </div>

            {/* High-Contrast Scannable QR Frame */}
            <div className="bg-white rounded-xl p-5 flex flex-col items-center justify-center min-h-[258px]">
              {qrError ? (
                <div className="text-center py-6 px-2">
                  <p className="text-sm font-medium text-[#B91C1C]">{qrError}</p>
                  <button
                    type="button"
                    onClick={() => void fetchNewToken()}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#14171A] text-white hover:bg-[#262B31] transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                </div>
              ) : qrDataUrl ? (
                <div className={`transition-opacity duration-150 ${loadingQr ? 'opacity-50' : 'opacity-100'}`}>
                  <img
                    src={qrDataUrl}
                    alt="Dynamic single-use employee attendance QR code"
                    className="w-52 h-52 sm:w-56 sm:h-56 block mx-auto"
                  />
                </div>
              ) : (
                <div className="w-52 h-52 rounded-lg bg-[#EEF0F2] animate-pulse" />
              )}

              <div className="mt-4 w-full flex items-center justify-between pt-3 border-t border-[#E5E7EB]">
                <div className="flex items-center gap-2.5">
                  <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90 shrink-0">
                    <circle
                      cx="20"
                      cy="20"
                      r={ringRadius}
                      fill="none"
                      stroke="#E5E7EB"
                      strokeWidth="3"
                    />
                    <circle
                      cx="20"
                      cy="20"
                      r={ringRadius}
                      fill="none"
                      stroke={isExpiringSoon ? '#B45309' : '#0F6B4E'}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={dashOffset}
                      className="transition-[stroke-dashoffset] duration-200 ease-linear"
                    />
                  </svg>
                  <div className="leading-tight">
                    <div
                      className={`font-mono tabular-nums text-sm font-semibold ${
                        isExpiringSoon ? 'text-[#B45309]' : 'text-[#14171A]'
                      }`}
                    >
                      {String(remainingSeconds).padStart(2, '0')}s remaining
                    </div>
                    <div className="text-[11px] text-[#5B6470]">
                      Rotates every {ttl}s · Single-use
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchNewToken()}
                  disabled={loadingQr}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5B6470] hover:text-[#14171A] hover:bg-[#F3F4F6] transition-colors disabled:opacity-40"
                  title="Refresh QR code now"
                  aria-label="Refresh QR code now"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingQr ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Footer line inside pass */}
            <div className="flex items-center justify-between text-xs text-white/60 pt-1">
              <span>
                {employee.shiftName
                  ? `${employee.shiftName} (${employee.shiftStart}–${employee.shiftEnd})`
                  : 'No shift assigned'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-white/75">
                <ShieldCheck className="w-3.5 h-3.5" />
                Protected
              </span>
            </div>
          </div>
        </div>

        {/* Immediate Scan Confirmation Banner */}
        {scanFeedback ? (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-white border border-[#0F6B4E]/30">
            <CheckCircle2 className="w-5 h-5 text-[#0F6B4E] shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-[#14171A]">
                {formatStatusLabel(scanFeedback.action)} recorded
              </div>
              <p className="text-xs text-[#5B6470] mt-0.5">
                {scanFeedback.message} · {formatShortTime(scanFeedback.createdAt)}
              </p>
            </div>
          </div>
        ) : null}

        {/* Admin-only quick copy button to test tablet scanner flow on a single desktop */}
        {employee.role === 'ADMIN' && tokenInfo ? (
          <button
            type="button"
            onClick={() => void copyPayloadForTest()}
            className="w-full py-2.5 px-4 rounded-lg border border-[#D8DCE2] bg-white hover:bg-[#F3F4F6] text-xs font-medium text-[#14171A] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy active QR token for scanner test
          </button>
        ) : null}
      </div>

      {/* Right: Current Status & Personal Attendance History */}
      <div className="lg:col-span-7 flex flex-col gap-6">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E5E7EB]">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#14171A]">
                Today&apos;s attendance state
              </h3>
              <p className="text-xs text-[#5B6470] mt-0.5">
                Present your QR card to the outlet tablet scanner to record check-in or check-out automatically.
              </p>
            </div>
            <span
              className={`text-sm font-semibold whitespace-nowrap ${
                currentlyCheckedIn ? 'text-[#0F6B4E]' : 'text-[#5B6470]'
              }`}
            >
              {currentlyCheckedIn ? 'On shift' : 'Off shift'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-5">
            <div>
              <div className="text-xs text-[#5B6470]">Department</div>
              <div className="text-sm font-medium text-[#14171A] mt-1">{employee.department}</div>
            </div>
            <div>
              <div className="text-xs text-[#5B6470]">Assigned outlet</div>
              <div className="text-sm font-medium text-[#14171A] mt-1">
                {employee.outletName ?? 'Not assigned'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#5B6470]">Latest activity</div>
              <div className="text-sm font-medium font-mono tabular-nums text-[#14171A] mt-1">
                {latestRecord
                  ? latestRecord.checkOutAt
                    ? `Out ${formatShortTime(latestRecord.checkOutAt)}`
                    : `In ${formatShortTime(latestRecord.checkInAt)}`
                  : 'No scans yet'}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#14171A]">
              Recent attendance history
            </h3>
            <span className="text-xs text-[#5B6470] tabular-nums">
              {history.length} records
            </span>
          </div>

          {loadingHistory ? (
            <div className="p-6 space-y-3">
              <div className="h-4 bg-[#EEF0F2] rounded w-full animate-pulse" />
              <div className="h-4 bg-[#EEF0F2] rounded w-5/6 animate-pulse" />
              <div className="h-4 bg-[#EEF0F2] rounded w-4/6 animate-pulse" />
            </div>
          ) : history.length === 0 ? (
            <div className="py-10 px-6 text-center text-sm text-[#5B6470]">
              No attendance records yet. Once your QR card is scanned at your assigned outlet, your check-in and check-out history will appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-xs font-medium text-[#5B6470] bg-[#FAFAFB]">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-4 py-3">Check-in</th>
                    <th className="px-4 py-3">Check-out</th>
                    <th className="px-4 py-3 text-right">Duration</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F2]">
                  {history.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-5 py-3 font-medium text-[#14171A] whitespace-nowrap">
                        {formatDate(row.workDate)}
                        <div className="text-xs font-normal text-[#5B6470]">
                          {row.outletName}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#14171A]">
                        {formatShortTime(row.checkInAt)}
                        {row.lateMinutes > 0 ? (
                          <div className="text-[11px] font-sans text-[#B45309]">
                            +{row.lateMinutes}m late
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#14171A]">
                        {formatShortTime(row.checkOutAt)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-right text-[#5B6470]">
                        {formatDurationMinutes(row.workMinutes)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusText status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
