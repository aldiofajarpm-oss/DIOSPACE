import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  KeyRound,
  Keyboard,
  MapPin,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../lib/auth-client';
import type { EmployeeProfile, Outlet, ScanResult } from '../types';
import { formatStatusLabel, formatTime, haversinePreviewMeters } from '../lib/format';

function playScanTone(success: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(success ? 880 : 280, ctx.currentTime);
    if (success) {
      osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.08);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Audio playback optional
  }
}

export function TabletScannerView({
  employee,
  outlets,
  kioskKey,
  onClearKioskKey,
  onToast,
}: {
  employee: EmployeeProfile | null;
  outlets: Outlet[];
  kioskKey: string | null;
  onClearKioskKey?: () => void;
  onToast: (kind: 'success' | 'error', text: string) => void;
}) {
  const [selectedOutletId, setSelectedOutletId] = useState<number | ''>(
    employee?.outletId ?? outlets[0]?.id ?? '',
  );
  const [kioskOutlet, setKioskOutlet] = useState<Outlet | null>(null);
  const [kioskDeviceName, setKioskDeviceName] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<boolean>(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [recentScans, setRecentScans] = useState<ScanResult[]>([]);
  const [showManualInput, setShowManualInput] = useState<boolean>(false);
  const [manualToken, setManualToken] = useState<string>('');
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const processingRef = useRef(false);
  const resultVisibleRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    resultVisibleRef.current = Boolean(result);
  }, [result]);

  useEffect(() => {
    const t = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Load kiosk outlet metadata if running in device-key mode
  useEffect(() => {
    if (!kioskKey) return;
    (async () => {
      try {
        const res = await fetch('/api/scanner/device-info', {
          headers: { 'X-Scanner-Key': kioskKey },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Invalid device key');
        if (data.outlet) setKioskOutlet(data.outlet as Outlet);
        if (data.device?.name) setKioskDeviceName(data.device.name as string);
      } catch (err) {
        onToast('error', err instanceof Error ? err.message : 'Device key invalid.');
      }
    })();
  }, [kioskKey, onToast]);

  useEffect(() => {
    if (!selectedOutletId && outlets.length > 0 && !kioskKey) {
      setSelectedOutletId(employee?.outletId ?? outlets[0].id);
    }
  }, [outlets, employee, selectedOutletId, kioskKey]);

  const activeOutlet = kioskKey
    ? kioskOutlet
    : outlets.find((o) => o.id === selectedOutletId) ?? null;

  // Geolocation watcher
  const requestGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported on this device.');
      return;
    }
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsError(null);
      },
      (err) => {
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable GPS to pass geofence checks.'
            : 'Unable to acquire GPS fix.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
    );
  }, []);

  useEffect(() => {
    requestGps();
  }, [requestGps]);

  const submitQrPayload = useCallback(
    async (payload: string) => {
      const trimmed = payload.trim();
      if (!trimmed || processingRef.current) return;
      if (!kioskKey && !selectedOutletId) {
        onToast('error', 'Select an outlet before scanning.');
        return;
      }

      processingRef.current = true;
      setProcessing(true);
      try {
        const body = JSON.stringify({
          qrPayload: trimmed,
          outletId: kioskKey ? undefined : Number(selectedOutletId),
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
        });

        const res = kioskKey
          ? await fetch('/api/scanner/process', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Scanner-Key': kioskKey,
              },
              body,
            })
          : await authFetch('/api/scanner/process', {
              method: 'POST',
              body,
            });

        const data = (await res.json()) as ScanResult & { error?: string };
        if (!data || typeof data.success !== 'boolean') {
          throw new Error(data.error || 'Unexpected scanner response.');
        }

        setResult(data);
        setRecentScans((prev) => [data, ...prev].slice(0, 6));
        playScanTone(data.success);
        setManualToken('');

        window.setTimeout(() => {
          setResult((curr) => (curr?.timestamp === data.timestamp ? null : curr));
        }, 4800);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Scan failed to process.';
        const fallback: ScanResult = {
          success: false,
          action: 'REJECTED',
          reasonCode: 'NETWORK_ERROR',
          message: msg,
          timestamp: new Date().toISOString(),
          distanceMeters: null,
          employee: null,
          outlet: activeOutlet
            ? { id: activeOutlet.id, code: activeOutlet.code, name: activeOutlet.name }
            : null,
          attendance: null,
        };
        setResult(fallback);
        playScanTone(false);
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    },
    [kioskKey, selectedOutletId, coords, activeOutlet, onToast],
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (overrideFacing?: 'environment' | 'user') => {
      const targetFacing = overrideFacing ?? facingMode;
      stopCamera();
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not available in this browser.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: targetFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
      } catch {
        setCameraError(
          'Camera permission was denied or no camera was found. You can still verify tokens using manual input.',
        );
        setCameraActive(false);
      }
    },
    [facingMode, stopCamera],
  );

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Continuous QR frame detection loop
  useEffect(() => {
    if (!cameraActive) return;

    const scanFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (
        video &&
        canvas &&
        video.readyState === video.HAVE_ENOUGH_DATA &&
        !processingRef.current &&
        !resultVisibleRef.current
      ) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (code?.data) {
              const now = Date.now();
              if (
                code.data !== lastScannedRef.current.value ||
                now - lastScannedRef.current.at > 4000
              ) {
                lastScannedRef.current = { value: code.data, at: now };
                void submitQrPayload(code.data);
              }
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [cameraActive, submitQrPayload]);

  const distanceToOutlet =
    coords && activeOutlet
      ? haversinePreviewMeters(
          coords.lat,
          coords.lng,
          activeOutlet.latitude,
          activeOutlet.longitude,
        )
      : null;

  const withinGeofence =
    distanceToOutlet != null && activeOutlet
      ? distanceToOutlet <= activeOutlet.geofenceRadiusMeters
      : null;

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-6">
      {/* Scanner Header Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-semibold text-[#14171A]">
                Outlet QR Scanner
              </h1>
              {kioskDeviceName ? (
                <span className="text-xs text-[#5B6470]">· {kioskDeviceName}</span>
              ) : null}
            </div>
            <p className="text-xs text-[#5B6470] mt-0.5">
              Automatic check-in and check-out detection. Point an employee&apos;s digital QR card at the camera.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!kioskKey ? (
            <select
              value={selectedOutletId}
              onChange={(e) => setSelectedOutletId(Number(e.target.value))}
              aria-label="Select scanner outlet"
              className="px-3 py-2 text-sm rounded-lg border border-[#D8DCE2] bg-white text-[#14171A] focus:outline-none focus:ring-2 focus:ring-[#0F6B4E]/30"
            >
              {outlets.length === 0 ? <option value="">No outlets configured</option> : null}
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={onClearKioskKey}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D8DCE2] bg-white hover:bg-[#F3F4F6] text-[#14171A]"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Disconnect kiosk key
            </button>
          )}
          <div className="font-mono tabular-nums text-sm font-semibold text-[#14171A] pl-1">
            {nowClock.toLocaleTimeString('en-GB', { hour12: false })}
          </div>
        </div>
      </div>

      {/* Main Split: Live Camera Viewport + Scan Result / Recent Scans */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="relative rounded-2xl overflow-hidden bg-[#14171A] aspect-[4/3] sm:aspect-[16/10] border border-[#262B31] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Subtle Viewfinder Guide Overlay when Camera Active */}
            {cameraActive && !result ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-56 h-56 sm:w-64 sm:h-64 relative">
                  <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-white rounded-tl-md" />
                  <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-white rounded-tr-md" />
                  <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-white rounded-bl-md" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-white rounded-br-md" />
                </div>
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#14171A]/75 text-white text-xs px-3 py-1.5 rounded-md inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                  Camera active · Ready to scan
                </div>
              </div>
            ) : null}

            {/* Idle Camera Prompt */}
            {!cameraActive && !result ? (
              <div className="text-center px-6 max-w-sm">
                <Camera className="w-10 h-10 text-white/50 mx-auto mb-3" />
                <h2 className="font-display text-lg font-medium text-white">
                  Start tablet camera
                </h2>
                <p className="text-xs text-white/60 mt-1 leading-relaxed">
                  {cameraError ??
                    'Enable camera access to automatically detect and validate rotating employee QR passes.'}
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F6B4E] hover:bg-[#0B523C] text-white text-sm font-medium transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Activate camera
                </button>
              </div>
            ) : null}

            {/* Immediate Full-Overlay Scan Result */}
            {result ? (
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center p-6 text-center ${
                  result.success ? 'bg-[#0F6B4E]' : 'bg-[#991B1B]'
                } text-white`}
              >
                {result.success ? (
                  <CheckCircle2 className="w-14 h-14 text-white mb-3" />
                ) : (
                  <XCircle className="w-14 h-14 text-white mb-3" />
                )}
                <div className="text-xs font-medium tracking-[0.12em] uppercase text-white/80">
                  {result.success ? formatStatusLabel(result.action) : 'Scan rejected'}
                </div>
                <h2 className="font-display text-3xl font-semibold mt-1">
                  {result.employee?.fullName ?? 'Unverified code'}
                </h2>
                {result.employee ? (
                  <p className="text-sm text-white/90 mt-1">
                    {result.employee.employeeCode} · {result.employee.position}
                  </p>
                ) : null}
                <p className="text-sm text-white/90 mt-3 max-w-md">{result.message}</p>
                <div className="mt-5 text-xs font-mono tabular-nums text-white/80">
                  {result.outlet?.name ?? 'Outlet'} · {formatTime(result.timestamp)}
                  {result.distanceMeters != null ? ` · ${result.distanceMeters}m` : ''}
                </div>
              </div>
            ) : null}
          </div>

          {/* Camera & GPS Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E5E7EB] rounded-xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {cameraActive ? (
                <>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8DCE2] text-xs font-medium text-[#14171A] hover:bg-[#F3F4F6]"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    Stop camera
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = facingMode === 'environment' ? 'user' : 'environment';
                      setFacingMode(nextMode);
                      void startCamera(nextMode);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#D8DCE2] text-xs font-medium text-[#14171A] hover:bg-[#F3F4F6]"
                  >
                    Switch lens
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F6B4E] text-xs font-medium text-white hover:bg-[#0B523C]"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Start camera
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowManualInput((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8DCE2] text-xs font-medium text-[#14171A] hover:bg-[#F3F4F6]"
              >
                <Keyboard className="w-3.5 h-3.5" />
                Manual token
              </button>
            </div>

            <button
              type="button"
              onClick={requestGps}
              className="inline-flex items-center gap-1.5 text-xs text-[#5B6470] hover:text-[#14171A]"
            >
              <MapPin className="w-3.5 h-3.5" />
              {coords ? (
                distanceToOutlet != null ? (
                  <span className={withinGeofence ? 'text-[#0F6B4E] font-medium' : 'text-[#B45309] font-medium'}>
                    {distanceToOutlet}m from outlet
                    {activeOutlet ? ` (limit ${activeOutlet.geofenceRadiusMeters}m)` : ''}
                  </span>
                ) : (
                  <span className="font-mono tabular-nums">
                    {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                  </span>
                )
              ) : (
                <span>{gpsError ? 'Retry GPS' : 'Acquire GPS'}</span>
              )}
            </button>
          </div>

          {showManualInput ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQrPayload(manualToken);
              }}
              className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste QR token payload (bm1....) to verify server-side"
                className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-[#D8DCE2] focus:outline-none focus:ring-2 focus:ring-[#0F6B4E]/30"
              />
              <button
                type="submit"
                disabled={processing || !manualToken.trim()}
                className="px-4 py-2 rounded-lg bg-[#14171A] text-white text-xs font-medium hover:bg-[#262B31] disabled:opacity-50 whitespace-nowrap"
              >
                {processing ? 'Validating…' : 'Process scan'}
              </button>
            </form>
          ) : null}
        </div>

        {/* Right: Outlet Details & Recent Scan Log */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {activeOutlet ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
              <div className="text-xs text-[#5B6470]">Assigned station</div>
              <div className="font-display text-lg font-semibold text-[#14171A] mt-0.5">
                {activeOutlet.name}
              </div>
              <p className="text-xs text-[#5B6470] mt-1">
                {activeOutlet.address}, {activeOutlet.city}
              </p>
              <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-[#EEF0F2] text-xs">
                <div>
                  <span className="text-[#5B6470]">Outlet code</span>
                  <div className="font-mono font-medium text-[#14171A] mt-0.5">
                    {activeOutlet.code}
                  </div>
                </div>
                <div>
                  <span className="text-[#5B6470]">Geofence radius</span>
                  <div className="font-mono tabular-nums font-medium text-[#14171A] mt-0.5">
                    {activeOutlet.geofenceRadiusMeters} meters
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#14171A]">
                Session scans
              </h3>
              <span className="text-xs text-[#5B6470] tabular-nums">
                {recentScans.length} scanned
              </span>
            </div>

            {recentScans.length === 0 ? (
              <div className="py-10 px-5 text-center text-xs text-[#5B6470]">
                Scans processed on this tablet session will appear here immediately with server timestamps.
              </div>
            ) : (
              <ul className="divide-y divide-[#EEF0F2]">
                {recentScans.map((scan, idx) => (
                  <li key={`${scan.timestamp}-${idx}`} className="px-5 py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#14171A] truncate">
                        {scan.employee?.fullName ?? 'Rejected token'}
                      </div>
                      <div className="text-xs text-[#5B6470] mt-0.5">
                        {scan.employee ? `${scan.employee.employeeCode} · ` : ''}
                        {scan.message}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-semibold ${
                          scan.success
                            ? scan.action === 'CHECK_OUT'
                              ? 'text-[#1E3A5F]'
                              : 'text-[#0F6B4E]'
                            : 'text-[#B91C1C]'
                        }`}
                      >
                        {formatStatusLabel(scan.action)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#5B6470] mt-0.5">
                        {formatTime(scan.timestamp)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
