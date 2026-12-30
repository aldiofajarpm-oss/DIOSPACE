import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Info, Lock, Mail } from 'lucide-react';

interface Props {
  email: string;
  password: string;
  onEmail: (v: string) => void;
  onPassword: (v: string) => void;
  onSubmit: () => void;
  busy: boolean;
  error: string | null;
  onSignOut?: () => void;
  onKiosk: (key: string) => void;
}

const headline = { fontFamily: "'Manrope', sans-serif" };
const field =
  'w-full pl-11 py-3 rounded-xl border border-[#C4C6CF] bg-white text-base text-[#0B1C30] focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 focus:outline-none';
const icon = 'absolute left-3.5 w-5 h-5 text-[#44474E] pointer-events-none';

const translate = (msg: string) =>
  msg.startsWith('Wrong') ? 'Email atau kata sandi salah.'
  : msg.includes('not registered') ? 'Akun ini belum terdaftar sebagai karyawan.'
  : msg.includes('inactive') ? 'Akun ini tidak aktif. Hubungi admin.'
  : 'Gagal masuk. Coba lagi.';

export function LoginScreen(p: Props) {
  const [show, setShow] = useState(false);
  const [kiosk, setKiosk] = useState(false);
  const [key, setKey] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    p.onSubmit();
  };

  return (
    <div
      className="min-h-screen bg-white sm:bg-[#F8F9FF] text-[#0B1C30] flex flex-col sm:items-center sm:justify-center px-6 py-8"
      style={{ fontFamily: "'Instrument Sans', sans-serif" }}
    >
      <main className="w-full sm:max-w-[440px] flex flex-col gap-8 sm:gap-6 sm:items-center">
        <header className="flex items-center gap-4 sm:flex-col sm:text-center">
          <img src="/icons/icon-192.png" alt="Logo Bonmanche Shift"
            className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl border border-[#C4C6CF]" />
          <span style={headline} className="text-[22px] sm:text-[28px] font-semibold sm:font-bold">
            Bonmanche Shift
          </span>
        </header>

        <section className="w-full flex flex-col gap-6 sm:bg-white sm:border sm:border-[#C4C6CF] sm:rounded-2xl sm:p-8">
          <h1 style={headline} className="text-[28px] sm:text-[22px] font-bold sm:font-semibold">
            Masuk ke akun
          </h1>

          {p.error ? (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#C4C6CF] bg-[#EFF4FF] px-4 py-3 text-sm">
              <Info className="w-5 h-5 shrink-0 text-[#0B2545]" />
              {translate(p.error)}
            </div>
          ) : null}

          <form onSubmit={submit} className="flex flex-col gap-6">
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Email</span>
                <span className="relative flex items-center">
                  <Mail className={icon} />
                  <input required type="email" autoComplete="email" autoCapitalize="none" placeholder="nama@bonmanche.id"
                    value={p.email} onChange={(e) => p.onEmail(e.target.value)} className={`${field} pr-4`} />
                </span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Kata sandi</span>
                <span className="relative flex items-center">
                  <Lock className={icon} />
                  <input required type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Masukkan kata sandi"
                    value={p.password} onChange={(e) => p.onPassword(e.target.value)} className={`${field} pr-12`} />
                  <button type="button" onClick={() => setShow(!show)} aria-pressed={show}
                    aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-2.5 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#44474E] hover:bg-[#EFF4FF]">
                    {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </span>
              </label>
            </div>
            <button type="submit" disabled={p.busy}
              className="w-full py-3.5 rounded-xl bg-[#0B2545] hover:bg-[#001026] text-white text-sm font-semibold disabled:opacity-50">
              {p.busy ? 'Memproses…' : 'Masuk'}
            </button>
          </form>

          <div className="border-t border-[#E2E4EA] pt-4 flex flex-col items-center gap-3 text-sm">
            {p.onSignOut ? (
              <button type="button" onClick={p.onSignOut} className="underline text-[#44474E]">Keluar dari akun ini</button>
            ) : null}
            <button type="button" onClick={() => setKiosk(!kiosk)} className="text-[#44474E] underline">
              Buka mode scanner tablet
            </button>
            {kiosk ? (
              <form className="w-full flex flex-col gap-2" onSubmit={(e) => {
                e.preventDefault();
                if (key.trim()) p.onKiosk(key.trim());
              }}>
                <input required type="password" value={key} onChange={(e) => setKey(e.target.value)}
                  placeholder="Device key scanner (bms_...)"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#C4C6CF] font-mono text-xs" />
                <button type="submit" className="w-full py-2.5 rounded-xl border border-[#0B2545] text-[#0B2545] font-semibold">
                  Buka scanner
                </button>
              </form>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
