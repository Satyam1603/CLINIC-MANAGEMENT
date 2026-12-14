import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  PlusCircle,
  ShieldCheck,
} from 'lucide-react';
import { RegisteredHospitalSummary } from '../types/clinic';
import {
  buildClinicShareUrl,
  loadHospitalRegistry,
  registerNewHospital,
  sanitizeSlug,
  saveClinicState,
  saveHospitalRegistry,
} from '../utils/clinicStore';

interface HospitalPortalGatewayProps {
  missingSlugNotice?: string | null;
  onEnterClinic: (slug: string) => void;
}

export const HospitalPortalGateway: React.FC<HospitalPortalGatewayProps> = ({
  missingSlugNotice,
  onEnterClinic,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(
    missingSlugNotice ? 'register' : 'login'
  );
  const [registry, setRegistry] = useState<RegisteredHospitalSummary[]>(() =>
    loadHospitalRegistry()
  );

  // Login Form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Registration Form
  const [clinicName, setClinicName] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicPhone, setClinicPhone] = useState('+91');
  const [clinicEmail, setClinicEmail] = useState('');
  const [gstOrRegNo, setGstOrRegNo] = useState('');
  const [doctorWhatsapp, setDoctorWhatsapp] = useState('+91');
  const [primaryDoctorName, setPrimaryDoctorName] = useState('Dr. ');
  const [primaryDoctorSpecialty, setPrimaryDoctorSpecialty] = useState('General Physician');
  const [primaryDoctorFee, setPrimaryDoctorFee] = useState('600');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [adminPin, setAdminPin] = useState('2026');
  const [regError, setRegError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  const [createdResult, setCreatedResult] = useState<{
    clinicName: string;
    slug: string;
    hospitalId: string;
    shareUrl: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const effectiveSlug = useMemo(() => {
    if (slugTouched) return sanitizeSlug(slugInput);
    return sanitizeSlug(clinicName);
  }, [clinicName, slugInput, slugTouched]);

  const handleCopy = (label: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const idClean = identifier.trim().toLowerCase();
    const localMatch = loadHospitalRegistry().find(
      (h) =>
        (h.slug.toLowerCase() === idClean ||
          h.loginUsername.toLowerCase() === idClean ||
          h.clinicEmail.toLowerCase() === idClean) &&
        (h.loginPassword === password || h.adminPin === password)
    );

    if (localMatch) {
      onEnterClinic(localMatch.slug);
      return;
    }

    // Also try remote Owner server registry if running
    try {
      const res = await fetch('http://127.0.0.1:4100/api/clinics/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: idClean, password }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.summary?.slug && data?.state) {
          const reg = loadHospitalRegistry().filter((h) => h.slug !== data.summary.slug);
          reg.push(data.summary);
          saveHospitalRegistry(reg);
          saveClinicState(data.state, false, data.summary.slug);
          onEnterClinic(data.summary.slug);
          return;
        }
      }
    } catch {
      // Ignore network errors when offline
    }

    setLoginError('Invalid hospital login name/slug or password.');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    const slug = effectiveSlug;
    if (!clinicName.trim() || !slug) {
      setRegError('Please enter a valid Hospital / Clinic Name and URL slug.');
      return;
    }
    if (loadHospitalRegistry().some((h) => h.slug === slug)) {
      setRegError(`The clinic link "/${slug}" is already registered. Choose a different slug.`);
      return;
    }
    if (!loginUsername.trim() || !loginPassword.trim()) {
      setRegError('Please choose a Hospital Login Username and Password.');
      return;
    }

    setIsRegistering(true);
    try {
      const { summary } = await registerNewHospital({
        clinicName,
        slug,
        clinicAddress: clinicAddress || 'Clinic Address On File',
        clinicPhone,
        clinicEmail: clinicEmail || `desk@${slug}.clinic`,
        gstOrRegNo,
        doctorWhatsapp: doctorWhatsapp === '+91' ? clinicPhone : doctorWhatsapp,
        loginUsername,
        loginPassword,
        adminPin,
        primaryDoctorName,
        primaryDoctorSpecialty,
        primaryDoctorFee: Number(primaryDoctorFee) || 600,
        ownerToolSyncUrl: 'http://127.0.0.1:4100/api/sync',
      });

      setRegistry(loadHospitalRegistry());
      setCreatedResult({
        clinicName: summary.clinicName,
        slug: summary.slug,
        hospitalId: summary.hospitalId,
        shareUrl: buildClinicShareUrl(summary.slug),
      });
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] text-[#111C18]">
      <header className="border-b border-[#E2E6E1] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F6E5C] text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-base font-bold text-[#111C18] sm:text-lg">
                Hospital Portal Gateway
              </h1>
              <p className="text-xs text-[#55635D]">
                Multi-Clinic Launchpad · Dedicated Clinic Links &amp; Owner Token Generation
              </p>
            </div>
          </div>
          <span className="hidden rounded-full border border-[#E2E6E1] bg-[#F7F8F6] px-3 py-1 font-mono text-xs font-medium text-[#55635D] sm:inline-block">
            {registry.length} Registered Clinic(s)
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-12">
        {/* Left 7 Cols: Login or Register */}
        <section className="lg:col-span-7">
          {missingSlugNotice && (
            <div className="mb-4 rounded-xl border border-[#F2D3B8] bg-[#FDF3EB] p-4 text-xs text-[#9A4F1B]">
              The clinic link <span className="font-mono font-bold">/{missingSlugNotice}</span> is not registered yet. Register it below to generate its dedicated clinic link and unique Owner token.
            </div>
          )}

          {createdResult && (
            <div className="mb-5 space-y-3 rounded-2xl border border-[#BFE3CE] bg-[#EAF6EF] p-5">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1B7A4B]" />
                <div>
                  <h2 className="text-base font-bold text-[#145C38]">
                    {createdResult.clinicName} Registered!
                  </h2>
                  <p className="text-xs text-[#145C38]/90">
                    Share the dedicated Clinic Link with your staff &amp; patients, and enter the Unique Hospital Token in your Owner Monitor Tool.
                  </p>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-[#BFE3CE] bg-white p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Dedicated Clinic Link (Isolated Portal)
                  </div>
                  <div className="mt-1 truncate font-mono text-xs font-semibold text-[#0F6E5C]">
                    {createdResult.shareUrl}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('link', createdResult.shareUrl)}
                      className="inline-flex items-center gap-1 rounded border border-[#D4DAD2] px-2 py-1 text-[11px] font-semibold text-[#111C18]"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedField === 'link' ? 'Copied' : 'Copy Link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEnterClinic(createdResult.slug)}
                      className="inline-flex items-center gap-1 rounded bg-[#0F6E5C] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Open Clinic Portal
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-[#BFE3CE] bg-white p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Unique Hospital Token (For Owner Portal)
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#111C18]">
                    {createdResult.hospitalId}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('token', createdResult.hospitalId)}
                    className="mt-2 inline-flex items-center gap-1 rounded border border-[#D4DAD2] px-2 py-1 text-[11px] font-semibold text-[#111C18]"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedField === 'token' ? 'Copied Token' : 'Copy Token'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#E2E6E1] bg-white">
            <div className="flex border-b border-[#E2E6E1] p-1.5">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-[#0F6E5C] text-white'
                    : 'text-[#55635D] hover:bg-[#F1F3EF]'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Hospital Portal Login
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-[#0F6E5C] text-white'
                    : 'text-[#55635D] hover:bg-[#F1F3EF]'
                }`}
              >
                <PlusCircle className="h-4 w-4" />
                Register New Hospital
              </button>
            </div>

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4 p-6">
                <div>
                  <h2 className="text-base font-bold text-[#111C18]">
                    Sign In to Open Your Hospital&apos;s Clinic Portal
                  </h2>
                  <p className="mt-0.5 text-xs text-[#55635D]">
                    Each hospital opens its own isolated clinic link, doctor roster, and patient queue.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                    Hospital Login Name / Clinic Slug / Email
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setLoginError('');
                    }}
                    placeholder="e.g. thoratclinic"
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                    Hospital Password or Admin PIN
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setLoginError('');
                      }}
                      placeholder="Enter hospital password or PIN"
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-3 text-sm"
                    />
                  </div>
                </div>

                {loginError && (
                  <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white hover:bg-[#0B5648]"
                >
                  Open Hospital Clinic Portal
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4 p-6">
                <div>
                  <h2 className="text-base font-bold text-[#111C18]">
                    Register a Hospital / Clinic &amp; Generate Unique Link + Token
                  </h2>
                  <p className="mt-0.5 text-xs text-[#55635D]">
                    Creates an isolated Clinic Portal URL (e.g. <span className="font-mono">/citycare</span>) and a Unique Token for the Owner Monitor.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Hospital / Clinic Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={clinicName}
                      onChange={(e) => setClinicName(e.target.value)}
                      placeholder="e.g. CityCare Multispeciality Clinic"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Unique Clinic Link Slug *
                    </label>
                    <input
                      type="text"
                      required
                      value={effectiveSlug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setSlugInput(e.target.value);
                      }}
                      placeholder="e.g. citycare"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
                    />
                    <div className="mt-1 truncate font-mono text-[10px] text-[#0F6E5C]">
                      Link: {buildClinicShareUrl(effectiveSlug || 'yourclinic')}
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Clinic Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      value={clinicPhone}
                      onChange={(e) => setClinicPhone(e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Clinic Email
                    </label>
                    <input
                      type="email"
                      value={clinicEmail}
                      onChange={(e) => setClinicEmail(e.target.value)}
                      placeholder="desk@citycare.in"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Clinic Address
                    </label>
                    <input
                      type="text"
                      value={clinicAddress}
                      onChange={(e) => setClinicAddress(e.target.value)}
                      placeholder="12, MG Road, Pune"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Reg. / GST No
                    </label>
                    <input
                      type="text"
                      value={gstOrRegNo}
                      onChange={(e) => setGstOrRegNo(e.target.value)}
                      placeholder="REG/MH/2026/0912"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                    />
                  </div>
                </div>

                <div className="grid gap-3 rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#111C18]">
                      Primary Doctor *
                    </label>
                    <input
                      type="text"
                      required
                      value={primaryDoctorName}
                      onChange={(e) => setPrimaryDoctorName(e.target.value)}
                      className="min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#111C18]">
                      Specialty
                    </label>
                    <input
                      type="text"
                      value={primaryDoctorSpecialty}
                      onChange={(e) => setPrimaryDoctorSpecialty(e.target.value)}
                      className="min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#111C18]">
                      OPD Fee (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={primaryDoctorFee}
                      onChange={(e) => setPrimaryDoctorFee(e.target.value)}
                      className="min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Hospital Login Username *
                    </label>
                    <input
                      type="text"
                      required
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="citycare_admin"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Hospital Password *
                    </label>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Set password"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Doctor Admin PIN
                    </label>
                    <input
                      type="text"
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                    Doctor EOD WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={doctorWhatsapp}
                    onChange={(e) => setDoctorWhatsapp(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
                  />
                </div>

                {regError && (
                  <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                    {regError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isRegistering}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white hover:bg-[#0B5648] disabled:opacity-60"
                >
                  <PlusCircle className="h-4 w-4" />
                  {isRegistering
                    ? 'Registering Clinic & Generating Token...'
                    : 'Register Hospital & Generate Link + Token'}
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Right 5 Cols: Registered Clinics & Shareable Links */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[#E2E6E1] bg-white p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#111C18]">
              <Building2 className="h-4 w-4 text-[#0F6E5C]" />
              Registered Clinics &amp; Dedicated Links
            </h3>
            <p className="mt-1 text-xs text-[#55635D]">
              Each link opens only that specific clinic&apos;s isolated portal. Use the Hospital Login Form on the left or open a clinic&apos;s shareable link directly.
            </p>

            <div className="mt-4 space-y-3">
              {registry.map((h) => {
                const shareUrl = buildClinicShareUrl(h.slug);
                return (
                  <div
                    key={h.slug}
                    className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#111C18]">{h.clinicName}</div>
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#0F6E5C]">
                          <Link2 className="h-3 w-3" />/{h.slug}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEnterClinic(h.slug)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#0F6E5C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B5648]"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E6E1] pt-2 text-[11px] text-[#55635D]">
                      <span>
                        Token: <span className="font-mono font-semibold text-[#111C18]">{h.hospitalId}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(h.slug, shareUrl)}
                        className="font-semibold text-[#0F6E5C] hover:underline"
                      >
                        {copiedField === h.slug ? 'Link Copied' : 'Copy Share Link'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
