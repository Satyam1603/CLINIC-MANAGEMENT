import React, { useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Phone,
  ShieldCheck,
  Stethoscope,
  User,
} from 'lucide-react';
import { DoctorProfile } from '../types/clinic';
import { getOwnerApiBaseUrl, normalizePhoneDigits } from '../utils/clinicStore';

interface DoctorLoginProps {
  clinicName: string;
  clinicSlug: string;
  hospitalId: string;
  ownerToolSyncUrl?: string;
  doctors: DoctorProfile[];
  onLoginSuccess: (doctorId: string) => void;
  onResetDoctorPassword: (doctorId: string, newPassword: string) => void;
}

export const DoctorLogin: React.FC<DoctorLoginProps> = ({
  clinicName,
  clinicSlug,
  hospitalId,
  ownerToolSyncUrl,
  doctors,
  onLoginSuccess,
  onResetDoctorPassword,
}) => {
  const [view, setView] = useState<'login' | 'forgot'>('login');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [error, setError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');

  // Forgot password state
  const [resetStep, setResetStep] = useState<'verify' | 'new_password'>('verify');
  const [resetLoginId, setResetLoginId] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [resetVerificationCode, setResetVerificationCode] = useState('');
  const [verifiedDoctor, setVerifiedDoctor] = useState<DoctorProfile | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetError, setResetError] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  const openForgotPassword = () => {
    setView('forgot');
    setResetStep('verify');
    setResetLoginId(loginId.trim());
    setResetPhone('');
    setResetVerificationCode('');
    setVerifiedDoctor(null);
    setNewPassword('');
    setConfirmPassword('');
    setResetError('');
    setError('');
    setSuccessNotice('');
  };

  const backToLogin = () => {
    setView('login');
    setResetError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessNotice('');
    const enteredId = loginId.trim().toLowerCase();
    const matchedDoctor = doctors.find(
      (doc) => doc.loginId.trim().toLowerCase() === enteredId && doc.loginPassword === password
    );

    if (!matchedDoctor) {
      setError('Invalid Doctor Login ID or Password.');
      return;
    }
    setError('');
    onLoginSuccess(matchedDoctor.id);
  };

  const handleVerifyDoctor = (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');

    const enteredId = resetLoginId.trim().toLowerCase();
    const phoneDigits = normalizePhoneDigits(resetPhone);
    const codeUpper = resetVerificationCode.trim().toUpperCase();
    const clinicTokenUpper = String(hospitalId || '').trim().toUpperCase();

    if (!enteredId || phoneDigits.length < 7 || !codeUpper) {
      setResetError('Enter your Doctor Login ID, registered mobile number, and Reg. No. or Hospital Token.');
      return;
    }

    const matched = doctors.find((doc) => {
      const idMatches = doc.loginId.trim().toLowerCase() === enteredId;
      const phoneMatches = normalizePhoneDigits(doc.whatsappNumber) === phoneDigits;
      const regMatches = Boolean(doc.regNo) && doc.regNo.trim().toUpperCase() === codeUpper;
      const hospitalMatches = Boolean(clinicTokenUpper) && codeUpper === clinicTokenUpper;
      return idMatches && phoneMatches && (regMatches || hospitalMatches);
    });

    if (!matched) {
      setResetError(
        'Doctor Login ID, registered mobile number, or Reg. No. / Hospital Token did not match.'
      );
      return;
    }

    setVerifiedDoctor(matched);
    setResetStep('new_password');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedDoctor) return;
    setResetError('');

    if (newPassword.length < 6) {
      setResetError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('New password and confirmation do not match.');
      return;
    }

    setIsResetting(true);
    try {
      const baseUrl =
        (ownerToolSyncUrl || '').replace(/\/api\/sync\/?$/, '') || getOwnerApiBaseUrl();
      try {
        const res = await fetch(
          `${baseUrl}/api/clinics/${encodeURIComponent(clinicSlug)}/doctors/reset-password`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              loginId: verifiedDoctor.loginId,
              whatsappNumber: resetPhone,
              verificationCode: resetVerificationCode,
              newPassword,
            }),
          }
        );
        if (res.status === 400 || res.status === 401) {
          const data = await res.json().catch(() => ({}));
          setResetError(data.error || 'Verification failed on server.');
          return;
        }
      } catch {
        // Offline / localStorage-only fallback continues below
      }

      onResetDoctorPassword(verifiedDoctor.id, newPassword);
      setLoginId(verifiedDoctor.loginId);
      setPassword('');
      setSuccessNotice(
        `Password updated for ${verifiedDoctor.name}. Sign in with your new password.`
      );
      setView('login');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-[#E2E6E1] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3F0] text-[#0F6E5C]">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#111C18]">
              {view === 'login' ? 'Doctor Sign-In' : 'Reset Doctor Password'}
            </h1>
            <p className="text-xs text-[#55635D]">
              {view === 'login'
                ? `${clinicName} · Individual Doctor Credentials Required`
                : `${clinicName} · Verify your doctor profile to reset password`}
            </p>
          </div>
        </div>

        {view === 'login' ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            {successNotice && (
              <div className="flex items-start gap-2 rounded-lg border border-[#BFE3CE] bg-[#EAF6EF] px-3 py-2.5 text-xs font-medium text-[#145C38]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1B7A4B]" />
                <span>{successNotice}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                Doctor Login ID
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => {
                    setLoginId(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter your Doctor Login ID"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 font-mono text-sm text-[#111C18] focus:border-[#0F6E5C]"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-[#111C18]">
                  Doctor Password
                </label>
                <button
                  type="button"
                  onClick={openForgotPassword}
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
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter your Doctor Password"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-10 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#55635D] hover:text-[#111C18]"
                >
                  {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5648]"
            >
              <ShieldCheck className="h-4 w-4" />
              Sign In to My Doctor Console
            </button>
          </form>
        ) : resetStep === 'verify' ? (
          <form onSubmit={handleVerifyDoctor} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                Doctor Login ID
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                <input
                  type="text"
                  required
                  value={resetLoginId}
                  onChange={(e) => {
                    setResetLoginId(e.target.value);
                    setResetError('');
                  }}
                  placeholder="e.g. ananya"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 font-mono text-sm text-[#111C18] focus:border-[#0F6E5C]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                Registered WhatsApp / Mobile Number
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                <input
                  type="tel"
                  required
                  value={resetPhone}
                  onChange={(e) => {
                    setResetPhone(e.target.value);
                    setResetError('');
                  }}
                  placeholder="+9198XXXXXXXX"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 font-mono text-sm text-[#111C18] focus:border-[#0F6E5C]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                Medical Reg. No. or Clinic Hospital Token
              </label>
              <div className="relative">
                <BadgeCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                <input
                  type="text"
                  required
                  value={resetVerificationCode}
                  onChange={(e) => {
                    setResetVerificationCode(e.target.value);
                    setResetError('');
                  }}
                  placeholder="e.g. MMC-2016-XXXXX or CLINIC-XXXX-HOSP"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 font-mono text-sm text-[#111C18] focus:border-[#0F6E5C]"
                />
              </div>
            </div>

            {resetError && (
              <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                {resetError}
              </div>
            )}

            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5648]"
            >
              <ShieldCheck className="h-4 w-4" />
              Verify Identity
            </button>

            <button
              type="button"
              onClick={backToLogin}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-4 text-xs font-semibold text-[#55635D] hover:border-[#0F6E5C] hover:text-[#111C18]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Doctor Sign-In
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-4">
            {verifiedDoctor && (
              <div className="rounded-xl border border-[#BFE3CE] bg-[#EAF6EF] px-3.5 py-2.5 text-xs text-[#145C38]">
                Verified: <span className="font-semibold">{verifiedDoctor.name}</span> (
                <span className="font-mono">{verifiedDoctor.loginId}</span>)
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                New Password (min. 6 characters)
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setResetError('');
                  }}
                  placeholder="Enter new password"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-10 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#55635D] hover:text-[#111C18]"
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setResetError('');
                  }}
                  placeholder="Re-enter new password"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                />
              </div>
            </div>

            {resetError && (
              <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                {resetError}
              </div>
            )}

            <button
              type="submit"
              disabled={isResetting}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5648] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isResetting ? 'Updating Password...' : 'Save New Password'}
            </button>

            <button
              type="button"
              onClick={backToLogin}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-4 text-xs font-semibold text-[#55635D] hover:border-[#0F6E5C] hover:text-[#111C18]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Cancel &amp; Return to Sign-In
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
