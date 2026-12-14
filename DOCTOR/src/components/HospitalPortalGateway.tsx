import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Phone,
  PlusCircle,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  buildClinicShareUrl,
  buildPatientPortalUrl,
  getOwnerApiBaseUrl,
  loadHospitalRegistry,
  normalizePhoneDigits,
  registerNewHospital,
  sanitizeSlug,
  saveClinicState,
  saveHospitalRegistry,
  updateLocalHospitalPassword,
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

  // Login Form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccess, setLoginSuccess] = useState('');

  // Hospital Forgot Password Form
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'verify' | 'new_password'>('verify');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetHospitalId, setResetHospitalId] = useState('');
  const [resetClinicPhone, setResetClinicPhone] = useState('');
  const [verifiedClinic, setVerifiedClinic] = useState<{ slug: string; clinicName: string } | null>(
    null
  );
  const [newHospitalPassword, setNewHospitalPassword] = useState('');
  const [confirmHospitalPassword, setConfirmHospitalPassword] = useState('');
  const [showNewHospitalPassword, setShowNewHospitalPassword] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [isResettingHospital, setIsResettingHospital] = useState(false);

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
  const [primaryDoctorLoginId, setPrimaryDoctorLoginId] = useState('');
  const [primaryDoctorPassword, setPrimaryDoctorPassword] = useState('');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regError, setRegError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  const [createdResult, setCreatedResult] = useState<{
    clinicName: string;
    slug: string;
    hospitalId: string;
    shareUrl: string;
    patientUrl: string;
    primaryDoctorLoginId: string;
    syncedToAdmin: boolean;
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
    setLoginSuccess('');
    const idClean = identifier.trim().toLowerCase();

    // Try remote Owner server registry first if reachable, fallback to local
    try {
      const res = await fetch(`${getOwnerApiBaseUrl()}/api/clinics/login`, {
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
      } else if (res.status === 401) {
        // Also check local in case hospital was updated locally offline
        const localMatch = loadHospitalRegistry().find(
          (h) =>
            (h.slug.toLowerCase() === idClean ||
              h.loginUsername.toLowerCase() === idClean ||
              h.clinicEmail.toLowerCase() === idClean) &&
            h.loginPassword === password
        );
        if (localMatch) {
          onEnterClinic(localMatch.slug);
          return;
        }
        setLoginError('Invalid hospital login name/slug or password.');
        return;
      }
    } catch {
      // Offline fallback below
    }

    const localMatch = loadHospitalRegistry().find(
      (h) =>
        (h.slug.toLowerCase() === idClean ||
          h.loginUsername.toLowerCase() === idClean ||
          h.clinicEmail.toLowerCase() === idClean) &&
        h.loginPassword === password
    );

    if (localMatch) {
      onEnterClinic(localMatch.slug);
      return;
    }

    setLoginError('Invalid hospital login name/slug or password.');
  };

  const openHospitalForgot = () => {
    setForgotMode(true);
    setForgotStep('verify');
    setResetIdentifier(identifier.trim());
    setResetHospitalId('');
    setResetClinicPhone('');
    setVerifiedClinic(null);
    setNewHospitalPassword('');
    setConfirmHospitalPassword('');
    setForgotError('');
    setLoginError('');
    setLoginSuccess('');
  };

  const handleVerifyHospitalReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    const idClean = resetIdentifier.trim().toLowerCase();
    const hospIdClean = resetHospitalId.trim().toUpperCase();
    const phoneDigits = normalizePhoneDigits(resetClinicPhone);

    if (!idClean || !hospIdClean || phoneDigits.length < 7) {
      setForgotError('Enter your Hospital Login / Slug, Unique Hospital Token, and Clinic Phone.');
      return;
    }

    try {
      const res = await fetch(`${getOwnerApiBaseUrl()}/api/clinics/forgot-password/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: idClean,
          hospitalId: hospIdClean,
          clinicPhone: resetClinicPhone,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setVerifiedClinic({ slug: data.slug, clinicName: data.clinicName });
        setForgotStep('new_password');
        return;
      }
      if (res.status === 401 || res.status === 400) {
        // Also check local registry in case the clinic was registered offline
        const localMatch = loadHospitalRegistry().find(
          (h) =>
            (h.slug.toLowerCase() === idClean ||
              h.loginUsername.toLowerCase() === idClean ||
              h.clinicEmail.toLowerCase() === idClean) &&
            h.hospitalId.trim().toUpperCase() === hospIdClean &&
            normalizePhoneDigits(h.clinicPhone) === phoneDigits
        );
        if (localMatch) {
          setVerifiedClinic({ slug: localMatch.slug, clinicName: localMatch.clinicName });
          setForgotStep('new_password');
          return;
        }
        const data = await res.json().catch(() => ({}));
        setForgotError(
          data.error || 'Hospital login, Unique Hospital Token, or clinic phone did not match.'
        );
        return;
      }
    } catch {
      // Offline fallback below
    }

    const localMatch = loadHospitalRegistry().find(
      (h) =>
        (h.slug.toLowerCase() === idClean ||
          h.loginUsername.toLowerCase() === idClean ||
          h.clinicEmail.toLowerCase() === idClean) &&
        h.hospitalId.trim().toUpperCase() === hospIdClean &&
        normalizePhoneDigits(h.clinicPhone) === phoneDigits
    );
    if (!localMatch) {
      setForgotError('Hospital login, Unique Hospital Token, or clinic phone did not match.');
      return;
    }
    setVerifiedClinic({ slug: localMatch.slug, clinicName: localMatch.clinicName });
    setForgotStep('new_password');
  };

  const handleResetHospitalPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedClinic) return;
    setForgotError('');

    if (newHospitalPassword.length < 6) {
      setForgotError('New password must be at least 6 characters.');
      return;
    }
    if (newHospitalPassword !== confirmHospitalPassword) {
      setForgotError('New password and confirmation do not match.');
      return;
    }

    setIsResettingHospital(true);
    try {
      try {
        const res = await fetch(`${getOwnerApiBaseUrl()}/api/clinics/forgot-password/reset`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: resetIdentifier.trim(),
            hospitalId: resetHospitalId.trim(),
            clinicPhone: resetClinicPhone,
            newPassword: newHospitalPassword,
          }),
        });
        if (res.status === 401 || res.status === 400) {
          const localExists = loadHospitalRegistry().some(
            (h) => h.slug.toLowerCase() === verifiedClinic.slug.toLowerCase()
          );
          if (!localExists) {
            const data = await res.json().catch(() => ({}));
            setForgotError(data.error || 'Password reset failed.');
            return;
          }
        }
      } catch {
        // Offline fallback below
      }

      updateLocalHospitalPassword(verifiedClinic.slug, newHospitalPassword);
      setIdentifier(resetIdentifier.trim() || verifiedClinic.slug);
      setPassword('');
      setForgotMode(false);
      setLoginSuccess(
        `Hospital password updated for ${verifiedClinic.clinicName}. Sign in with your new password.`
      );
    } finally {
      setIsResettingHospital(false);
    }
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
    if (!primaryDoctorLoginId.trim() || !primaryDoctorPassword.trim()) {
      setRegError('Please set a Login ID and Password for the Primary Doctor.');
      return;
    }

    setIsRegistering(true);
    try {
      const { summary, state, syncedToAdmin } = await registerNewHospital({
        clinicName,
        slug,
        clinicAddress: clinicAddress || 'Clinic Address On File',
        clinicPhone,
        clinicEmail: clinicEmail || `desk@${slug}.clinic`,
        gstOrRegNo,
        doctorWhatsapp: doctorWhatsapp === '+91' ? clinicPhone : doctorWhatsapp,
        loginUsername,
        loginPassword,
        primaryDoctorName,
        primaryDoctorSpecialty,
        primaryDoctorFee: Number(primaryDoctorFee) || 600,
        primaryDoctorLoginId,
        primaryDoctorPassword,
        ownerToolSyncUrl: `${getOwnerApiBaseUrl()}/api/sync`,
      });

      setCreatedResult({
        clinicName: summary.clinicName,
        slug: summary.slug,
        hospitalId: summary.hospitalId,
        shareUrl: buildClinicShareUrl(summary.slug),
        patientUrl: buildPatientPortalUrl(summary.slug),
        primaryDoctorLoginId: state.doctors[0]?.loginId || primaryDoctorLoginId.trim().toLowerCase(),
        syncedToAdmin,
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
                Private Multi-Clinic Launchpad · Isolated Doctor &amp; Patient Portals
              </p>
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-[#BFE3CE] bg-[#EAF6EF] px-3 py-1 text-xs font-semibold text-[#145C38] sm:inline-flex">
            <Lock className="h-3.5 w-3.5" />
            Tenant-Isolated Gateway
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-12">
        {/* Left 7 Cols: Login or Register */}
        <section className="lg:col-span-7">
          {missingSlugNotice && (
            <div className="mb-4 rounded-xl border border-[#F2D3B8] bg-[#FDF3EB] p-4 text-xs text-[#9A4F1B]">
              The clinic link <span className="font-mono font-bold">/{missingSlugNotice}</span> is not registered yet. Register it below to generate its dedicated Doctor &amp; Patient links and automatically push its Token to the Owner Admin Portal.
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
                    {createdResult.syncedToAdmin
                      ? 'Your Unique Hospital Token has been automatically registered on the Owner Admin Portal.'
                      : 'Registered locally. Start Owner Monitor server to auto-sync your Unique Hospital Token.'}
                  </p>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-[#BFE3CE] bg-white p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Doctor Portal Link (Isolated)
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
                      Open Doctor Portal
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-[#BFE3CE] bg-white p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Unique Hospital Token (Auto-Synced to Admin)
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#111C18]">
                    {createdResult.hospitalId}
                  </div>
                  <div className="mt-1 text-[11px] text-[#55635D]">
                    Doctor ID: <span className="font-mono font-semibold text-[#111C18]">{createdResult.primaryDoctorLoginId}</span>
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

                <div className="rounded-lg border border-[#BFE3CE] bg-white p-3 sm:col-span-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Patient Portal Startup Link (No Doctor Access)
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-semibold text-[#0F6E5C]">
                      {createdResult.patientUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('patientUrl', createdResult.patientUrl)}
                      className="inline-flex items-center gap-1 rounded border border-[#D4DAD2] px-2 py-1 text-[11px] font-semibold text-[#111C18]"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedField === 'patientUrl' ? 'Copied' : 'Copy Patient Link'}
                    </button>
                  </div>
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
              forgotMode ? (
                forgotStep === 'verify' ? (
                  <form onSubmit={handleVerifyHospitalReset} className="space-y-4 p-6">
                    <div>
                      <h2 className="text-base font-bold text-[#111C18]">
                        Reset Hospital Portal Password
                      </h2>
                      <p className="mt-0.5 text-xs text-[#55635D]">
                        Verify your hospital login, Unique Hospital Token, and registered clinic phone number.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Hospital Login Name / Clinic Slug / Email
                      </label>
                      <input
                        type="text"
                        required
                        value={resetIdentifier}
                        onChange={(e) => {
                          setResetIdentifier(e.target.value);
                          setForgotError('');
                        }}
                        placeholder="Enter your hospital login or slug"
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Unique Hospital Token
                      </label>
                      <div className="relative">
                        <BadgeCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                        <input
                          type="text"
                          required
                          value={resetHospitalId}
                          onChange={(e) => {
                            setResetHospitalId(e.target.value);
                            setForgotError('');
                          }}
                          placeholder="e.g. CLINIC-1234-HOSP"
                          className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-3 font-mono text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Registered Clinic Phone Number
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                        <input
                          type="tel"
                          required
                          value={resetClinicPhone}
                          onChange={(e) => {
                            setResetClinicPhone(e.target.value);
                            setForgotError('');
                          }}
                          placeholder="+91XXXXXXXXXX"
                          className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-3 font-mono text-sm"
                        />
                      </div>
                    </div>

                    {forgotError && (
                      <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                        {forgotError}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white hover:bg-[#0B5648]"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Verify Hospital Identity
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setForgotError('');
                      }}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-4 text-xs font-semibold text-[#55635D] hover:border-[#0F6E5C] hover:text-[#111C18]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to Hospital Login
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetHospitalPassword} className="space-y-4 p-6">
                    <div>
                      <h2 className="text-base font-bold text-[#111C18]">
                        Set New Hospital Password
                      </h2>
                      {verifiedClinic && (
                        <p className="mt-1 rounded-lg border border-[#BFE3CE] bg-[#EAF6EF] px-3 py-2 text-xs text-[#145C38]">
                          Verified: <span className="font-semibold">{verifiedClinic.clinicName}</span> (
                          <span className="font-mono">/{verifiedClinic.slug}</span>)
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        New Hospital Password (min. 6 characters)
                      </label>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                        <input
                          type={showNewHospitalPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={newHospitalPassword}
                          onChange={(e) => {
                            setNewHospitalPassword(e.target.value);
                            setForgotError('');
                          }}
                          placeholder="Enter new hospital password"
                          className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-10 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewHospitalPassword((prev) => !prev)}
                          aria-label={showNewHospitalPassword ? 'Hide new password' : 'Show new password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#55635D] hover:text-[#111C18]"
                        >
                          {showNewHospitalPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                        <input
                          type={showNewHospitalPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={confirmHospitalPassword}
                          onChange={(e) => {
                            setConfirmHospitalPassword(e.target.value);
                            setForgotError('');
                          }}
                          placeholder="Re-enter new hospital password"
                          className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-3 text-sm"
                        />
                      </div>
                    </div>

                    {forgotError && (
                      <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                        {forgotError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isResettingHospital}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white hover:bg-[#0B5648] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {isResettingHospital ? 'Updating Password...' : 'Save New Hospital Password'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setForgotError('');
                      }}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-4 text-xs font-semibold text-[#55635D] hover:border-[#0F6E5C] hover:text-[#111C18]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Cancel &amp; Return to Login
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-4 p-6">
                  <div>
                    <h2 className="text-base font-bold text-[#111C18]">
                      Sign In to Open Your Hospital&apos;s Doctor Portal
                    </h2>
                    <p className="mt-0.5 text-xs text-[#55635D]">
                      Enter your hospital credentials to open only your clinic&apos;s private workspace. Other hospitals&apos; details are never exposed.
                    </p>
                  </div>

                  {loginSuccess && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#BFE3CE] bg-[#EAF6EF] px-3 py-2.5 text-xs font-medium text-[#145C38]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1B7A4B]" />
                      <span>{loginSuccess}</span>
                    </div>
                  )}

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
                      placeholder="Enter your hospital login or slug"
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-semibold text-[#111C18]">
                        Hospital Password
                      </label>
                      <button
                        type="button"
                        onClick={openHospitalForgot}
                        className="text-xs font-semibold text-[#0F6E5C] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setLoginError('');
                        }}
                        placeholder="Enter hospital password"
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#55635D] hover:text-[#111C18]"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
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
                    Open Hospital Doctor Portal
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4 p-6">
                <div>
                  <h2 className="text-base font-bold text-[#111C18]">
                    Register a Hospital / Clinic &amp; Auto-Sync Token
                  </h2>
                  <p className="mt-0.5 text-xs text-[#55635D]">
                    Creates an isolated Clinic Portal URL (e.g. <span className="font-mono">/citycare</span>) and automatically registers its Unique Token on the Owner Admin Portal.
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

                <div className="space-y-3 rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3">
                  <div className="grid gap-3 sm:grid-cols-3">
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

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#111C18]">
                        Primary Doctor Login ID *
                      </label>
                      <input
                        type="text"
                        required
                        value={primaryDoctorLoginId}
                        onChange={(e) => setPrimaryDoctorLoginId(e.target.value)}
                        placeholder="e.g. dr.rahul"
                        className="min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#111C18]">
                        Primary Doctor Password *
                      </label>
                      <input
                        type="password"
                        required
                        value={primaryDoctorPassword}
                        onChange={(e) => setPrimaryDoctorPassword(e.target.value)}
                        placeholder="Set doctor password"
                        className="min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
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
                      placeholder="Set hospital password"
                      className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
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
                    ? 'Registering Clinic & Syncing Token...'
                    : 'Register Hospital & Generate Link + Token'}
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Right 5 Cols: Privacy & Portal Architecture (Zero other hospital details) */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[#E2E6E1] bg-white p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#111C18]">
              <Lock className="h-4 w-4 text-[#0F6E5C]" />
              Strict Multi-Hospital Isolation
            </h3>
            <p className="text-xs leading-relaxed text-[#55635D]">
              This gateway never displays registered hospitals, links, or tokens to unauthenticated visitors. Sign in with your own hospital credentials or register a new clinic to receive your private links.
            </p>

            <div className="space-y-2.5">
              <div className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111C18]">
                  <ShieldCheck className="h-4 w-4 text-[#0F6E5C]" />
                  Automatic Owner Token Registration
                </div>
                <p className="mt-1 text-[11px] text-[#55635D]">
                  When a new hospital registers, its Unique Hospital Token is automatically added to the Owner Admin Portal.
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111C18]">
                  <Stethoscope className="h-4 w-4 text-[#0F6E5C]" />
                  Per-Doctor Login Isolation
                </div>
                <p className="mt-1 text-[11px] text-[#55635D]">
                  Each doctor logs in with their own Login ID and Password. Doctors cannot view another doctor&apos;s patients, bills, or clinical details—only their colleague&apos;s contact number and note.
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111C18]">
                  <Users className="h-4 w-4 text-[#0F6E5C]" />
                  Dedicated Patient Portal Startup
                </div>
                <p className="mt-1 text-[11px] text-[#55635D]">
                  Patients use the standalone Patient Portal (enter Name &amp; Mobile Number) with zero visibility or access to the Doctor Portal.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
