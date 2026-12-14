import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  BedDouble,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Users,
} from 'lucide-react';

interface DoctorItem {
  id: string;
  name: string;
  specialty: string;
  qualification: string;
  room: string;
  baseFee: number;
  status: string;
  statusNote: string;
}

interface PatientItem {
  id: string;
  tokenNumber: string;
  patientName: string;
  phone: string;
  age: number;
  gender: string;
  doctorId: string;
  visitType: string;
  appointmentDate: string;
  appointmentSlot: string;
  chiefComplaint: string;
  patientNote?: string;
  status: string;
  inpatientDetails?: {
    category: string;
    admittedDate: string;
    admittedTime: string;
    admittedDay: string;
    wardOrBed?: string;
  };
  diagnosis?: string;
  billAmount: number;
  paymentStatus: string;
  followUpDate?: string;
  followUpTime?: string;
  prescriptionPhotoDataUrl?: string;
}

interface HospitalSnapshot {
  hospitalId: string;
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicEmail: string;
  gstOrRegNo: string;
  registeredAt: string;
  syncedAt: string;
  doctors: DoctorItem[];
  appointments: PatientItem[];
}

interface LinkedHospital {
  hospitalId: string;
  label: string;
  addedAt: string;
  autoRegistered?: boolean;
  connected: boolean;
  snapshot: HospitalSnapshot | null;
}

const TOKEN_STORAGE_KEY = 'thorat_owner_session_token_v1';

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [ownerUsername, setOwnerUsername] = useState<string>('');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccess, setLoginSuccess] = useState('');

  // Forgot password state
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'verify' | 'new_password'>('verify');
  const [resetUsername, setResetUsername] = useState('');
  const [verificationKey, setVerificationKey] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newOwnerPassword, setNewOwnerPassword] = useState('');
  const [confirmOwnerPassword, setConfirmOwnerPassword] = useState('');
  const [newRecoveryKey, setNewRecoveryKey] = useState('');
  const [showNewOwnerPassword, setShowNewOwnerPassword] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [isResettingOwner, setIsResettingOwner] = useState(false);

  const [hospitals, setHospitals] = useState<LinkedHospital[]>([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');
  const [newHospitalId, setNewHospitalId] = useState('');
  const [newHospitalLabel, setNewHospitalLabel] = useState('');
  const [addError, setAddError] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [viewSection, setViewSection] = useState<'overview' | 'doctors' | 'patients'>('overview');

  const fetchHospitals = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/hospitals', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        return;
      }
      const data = await res.json();
      const list = (data.hospitals || []) as LinkedHospital[];
      setHospitals(list);
      setSelectedHospitalId((prev) =>
        prev && list.some((h) => h.hospitalId === prev) ? prev : list[0]?.hospitalId || ''
      );
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setOwnerUsername(d.username || 'Owner');
        void fetchHospitals(token);
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
      });
  }, [token, fetchHospitals]);

  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => void fetchHospitals(token), 3000);
    return () => clearInterval(id);
  }, [token, fetchHospitals]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername.trim(), password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'Authentication failed.');
        return;
      }
      localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      setToken(data.token);
      setOwnerUsername(data.username);
      setLoginPassword('');
    } catch {
      setLoginError('Cannot reach Owner Monitor server.');
    }
  };

  const openForgotPassword = () => {
    setForgotMode(true);
    setForgotStep('verify');
    setResetUsername(loginUsername.trim());
    setVerificationKey('');
    setResetToken('');
    setNewOwnerPassword('');
    setConfirmOwnerPassword('');
    setNewRecoveryKey('');
    setForgotError('');
    setLoginError('');
    setLoginSuccess('');
  };

  const handleVerifyOwnerReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setIsResettingOwner(true);
    try {
      const res = await fetch('/api/owner/forgot-password/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: resetUsername.trim(),
          verificationKey: verificationKey.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setForgotError(
          data.error || 'Owner login name, Recovery Key, or Linked Hospital Token did not match.'
        );
        return;
      }
      setResetToken(data.resetToken);
      setForgotStep('new_password');
    } catch {
      setForgotError('Cannot reach Owner Monitor server.');
    } finally {
      setIsResettingOwner(false);
    }
  };

  const handleResetOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (newOwnerPassword.length < 6) {
      setForgotError('New password must be at least 6 characters.');
      return;
    }
    if (newOwnerPassword !== confirmOwnerPassword) {
      setForgotError('New password and confirmation do not match.');
      return;
    }

    setIsResettingOwner(true);
    try {
      const res = await fetch('/api/owner/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: resetUsername.trim(),
          resetToken,
          newPassword: newOwnerPassword,
          newRecoveryKey: newRecoveryKey.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setForgotError(data.error || 'Could not reset owner password.');
        return;
      }
      setLoginUsername(resetUsername.trim());
      setLoginPassword('');
      setForgotMode(false);
      setLoginSuccess('Owner password updated successfully. Sign in with your new password.');
    } catch {
      setForgotError('Cannot reach Owner Monitor server.');
    } finally {
      setIsResettingOwner(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await fetch('/api/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setHospitals([]);
  };

  const handleAddHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newHospitalId.trim()) return;
    setAddError('');
    const res = await fetch('/api/hospitals/add', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        hospitalId: newHospitalId.trim().toUpperCase(),
        label: newHospitalLabel.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAddError(data.error || 'Could not add hospital ID.');
      return;
    }
    setNewHospitalId('');
    setNewHospitalLabel('');
    await fetchHospitals(token);
    setSelectedHospitalId(data.hospitalId);
  };

  const handleRemoveHospital = async (hospitalId: string) => {
    if (!token) return;
    await fetch(`/api/hospitals/${encodeURIComponent(hospitalId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await fetchHospitals(token);
  };

  const selectedHospital = useMemo(
    () => hospitals.find((h) => h.hospitalId === selectedHospitalId) || hospitals[0] || null,
    [hospitals, selectedHospitalId]
  );

  const selectedDoctorMap = useMemo(() => {
    const docs = selectedHospital?.snapshot?.doctors || [];
    return new Map(docs.map((d) => [d.id, d.name]));
  }, [selectedHospital]);

  const filteredPatients = useMemo(() => {
    const list = selectedHospital?.snapshot?.appointments || [];
    const q = patientSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.patientName.toLowerCase().includes(q) ||
        p.tokenNumber.toLowerCase().includes(q) ||
        (p.diagnosis || '').toLowerCase().includes(q) ||
        (selectedDoctorMap.get(p.doctorId) || '').toLowerCase().includes(q)
    );
  }, [selectedHospital, patientSearch, selectedDoctorMap]);

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8F6] p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E6E1] bg-white p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F6E5C] text-white">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#111C18]">
                {forgotMode ? 'Reset Owner Password' : 'Owner Hospital Monitor'}
              </h1>
              <p className="text-xs text-[#55635D]">
                {forgotMode
                  ? 'Verify your owner account to set a new password'
                  : 'Private multi-hospital command hub · Authorized owner login only'}
              </p>
            </div>
          </div>

          {forgotMode ? (
            forgotStep === 'verify' ? (
              <form onSubmit={handleVerifyOwnerReset} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                    Owner Login Name
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={resetUsername}
                    onChange={(e) => {
                      setResetUsername(e.target.value);
                      setForgotError('');
                    }}
                    placeholder="Enter owner username"
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                    Owner Recovery Key or Linked Hospital Token
                  </label>
                  <div className="relative">
                    <BadgeCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                    <input
                      type="text"
                      required
                      value={verificationKey}
                      onChange={(e) => {
                        setVerificationKey(e.target.value);
                        setForgotError('');
                      }}
                      placeholder="e.g. CLINIC-1234-HOSP or Recovery Key"
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-3 font-mono text-sm"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#55635D]">
                    Enter your Owner Recovery Key or any Unique Hospital Token linked to this hub.
                  </p>
                </div>

                {forgotError && (
                  <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                    {forgotError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isResettingOwner}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white hover:bg-[#0B5648] disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {isResettingOwner ? 'Verifying...' : 'Verify Owner Identity'}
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
                  Back to Owner Sign-In
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetOwnerPassword} className="space-y-4">
                <div className="rounded-xl border border-[#BFE3CE] bg-[#EAF6EF] px-3.5 py-2.5 text-xs text-[#145C38]">
                  Verified Owner: <span className="font-mono font-semibold">{resetUsername}</span>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                    New Owner Password (min. 6 characters)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                    <input
                      type={showNewOwnerPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newOwnerPassword}
                      onChange={(e) => {
                        setNewOwnerPassword(e.target.value);
                        setForgotError('');
                      }}
                      placeholder="Enter new owner password"
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-10 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewOwnerPassword((prev) => !prev)}
                      aria-label={showNewOwnerPassword ? 'Hide new password' : 'Show new password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#55635D] hover:text-[#111C18]"
                    >
                      {showNewOwnerPassword ? (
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
                      type={showNewOwnerPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmOwnerPassword}
                      onChange={(e) => {
                        setConfirmOwnerPassword(e.target.value);
                        setForgotError('');
                      }}
                      placeholder="Re-enter new owner password"
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-9 pr-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                    Set / Update Owner Recovery Key (Optional)
                  </label>
                  <input
                    type="text"
                    value={newRecoveryKey}
                    onChange={(e) => setNewRecoveryKey(e.target.value)}
                    placeholder="Optional dedicated recovery passphrase"
                    className="min-h-[42px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
                  />
                </div>

                {forgotError && (
                  <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
                    {forgotError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isResettingOwner}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white hover:bg-[#0B5648] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isResettingOwner ? 'Updating Password...' : 'Save New Owner Password'}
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
                  Cancel &amp; Return to Sign-In
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {loginSuccess && (
                <div className="flex items-start gap-2 rounded-lg border border-[#BFE3CE] bg-[#EAF6EF] px-3 py-2.5 text-xs font-medium text-[#145C38]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1B7A4B]" />
                  <span>{loginSuccess}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                  Owner Login Name
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginUsername}
                  onChange={(e) => {
                    setLoginUsername(e.target.value);
                    setLoginError('');
                  }}
                  placeholder="Enter owner username"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#111C18]">
                    Owner Password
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
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      setLoginError('');
                    }}
                    placeholder="Enter owner password"
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] pl-3 pr-10 text-sm"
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
                <ShieldCheck className="h-4 w-4" />
                Sign In to Owner Dashboard
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const snap = selectedHospital?.snapshot || null;
  const totalDoctors = snap?.doctors.length || 0;
  const totalPatients = snap?.appointments.length || 0;
  const admittedCount =
    snap?.appointments.filter((a) => a.status === 'admitted').length || 0;
  const totalRevenue =
    snap?.appointments
      .filter((a) => a.status === 'completed')
      .reduce((s, a) => s + (a.billAmount || 0), 0) || 0;

  return (
    <div className="min-h-screen bg-[#F7F8F6] text-[#111C18]">
      <header className="sticky top-0 z-30 border-b border-[#E2E6E1] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F6E5C] text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold text-[#111C18]">
                Owner Hospital Network Monitor
              </div>
              <div className="text-[11px] text-[#55635D]">
                Private Command Hub · Signed in as <span className="font-semibold">{ownerUsername}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => token && void fetchHospitals(token)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Sync
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#55635D] hover:border-[#B9382C] hover:text-[#B9382C]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left 4 Cols: Add Hospital by Unique ID & Registered Hospitals */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-[#E2E6E1] bg-white p-4">
            <h2 className="text-sm font-semibold text-[#111C18]">
              Add Hospital by Unique Token
            </h2>
            <p className="mt-0.5 text-xs text-[#55635D]">
              Newly registered hospitals appear automatically below with their Token. You can also connect an external hospital Token manually here.
            </p>

            <form onSubmit={handleAddHospital} className="mt-3 space-y-2.5">
              <input
                type="text"
                required
                value={newHospitalId}
                onChange={(e) => setNewHospitalId(e.target.value)}
                placeholder="e.g. THORAT-8421-HOSP"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs uppercase"
              />
              <input
                type="text"
                value={newHospitalLabel}
                onChange={(e) => setNewHospitalLabel(e.target.value)}
                placeholder="Optional custom label (e.g. Pune Main Branch)"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
              {addError && <p className="text-xs text-[#8F281F]">{addError}</p>}
              <button
                type="submit"
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F6E5C] px-3 text-xs font-semibold text-white hover:bg-[#0B5648]"
              >
                <Plus className="h-4 w-4" />
                Connect Hospital to Dashboard
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-[#E2E6E1] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111C18]">
                Connected Hospitals ({hospitals.length})
              </h2>
            </div>

            {hospitals.length > 0 ? (
              <div className="space-y-2">
                {hospitals.map((h) => {
                  const isActive = selectedHospital?.hospitalId === h.hospitalId;
                  return (
                    <div
                      key={h.hospitalId}
                      className={`rounded-xl border p-3 transition-colors ${
                        isActive
                          ? 'border-[#0F6E5C] bg-[#E8F3F0]/60'
                          : 'border-[#E2E6E1] bg-[#F7F8F6]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedHospitalId(h.hospitalId)}
                          className="flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-[#111C18]">
                            <Building2 className="h-4 w-4 text-[#0F6E5C]" />
                            {h.snapshot?.clinicName || h.label}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-semibold text-[#0F6E5C]">
                            <span>Token: {h.hospitalId}</span>
                            {h.autoRegistered && (
                              <span className="rounded bg-[#EAF6EF] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#145C38]">
                                Auto-Registered
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] text-[#55635D]">
                            {h.connected
                              ? `Live · ${h.snapshot?.doctors.length || 0} Doctors · ${
                                  h.snapshot?.appointments.length || 0
                                } Patients`
                              : 'Waiting for first sync from clinic portal...'}
                          </div>
                        </button>
                        <button
                          type="button"
                          title="Remove hospital from owner dashboard"
                          onClick={() => void handleRemoveHospital(h.hospitalId)}
                          className="rounded p-1 text-[#55635D] hover:bg-[#FCEEEC] hover:text-[#8F281F]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#55635D]">
                No hospitals added yet. Enter a hospital&apos;s Unique ID above to monitor its doctors and patients.
              </p>
            )}
          </div>
        </aside>

        {/* Right 8 Cols: Selected Hospital Doctors & Patients */}
        <section className="space-y-4 lg:col-span-8">
          {selectedHospital ? (
            snap ? (
              <>
                <div className="rounded-xl border border-[#E2E6E1] bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E6E1] pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-[#111C18]">{snap.clinicName}</h2>
                        <span className="rounded bg-[#E8F3F0] px-2 py-0.5 font-mono text-xs font-semibold text-[#0F6E5C]">
                          {snap.hospitalId}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#55635D]">
                        {snap.clinicAddress} · {snap.clinicPhone} · Last Synced:{' '}
                        {new Date(snap.syncedAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3">
                      <div className="text-[11px] text-[#55635D]">Doctors</div>
                      <div className="font-mono text-xl font-bold text-[#111C18]">
                        {totalDoctors}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3">
                      <div className="text-[11px] text-[#55635D]">Patients Today</div>
                      <div className="font-mono text-xl font-bold text-[#0F6E5C]">
                        {totalPatients}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3">
                      <div className="text-[11px] text-[#55635D]">Admit / ICU / Critical</div>
                      <div className="font-mono text-xl font-bold text-[#1D4E89]">
                        {admittedCount}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3">
                      <div className="text-[11px] text-[#55635D]">Billed Revenue</div>
                      <div className="font-mono text-xl font-bold text-[#1B7A4B]">
                        ₹{totalRevenue.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section Tabs */}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'overview', label: 'Doctors & Patients Overview' },
                      { id: 'doctors', label: `All Doctors (${totalDoctors})` },
                      { id: 'patients', label: `All Patients (${totalPatients})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setViewSection(tab.id)}
                      className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
                        viewSection === tab.id
                          ? 'bg-[#0F6E5C] text-white'
                          : 'border border-[#E2E6E1] bg-white text-[#55635D]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {(viewSection === 'overview' || viewSection === 'doctors') && (
                  <div className="rounded-xl border border-[#E2E6E1] bg-white p-5">
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#111C18]">
                      <Stethoscope className="h-4 w-4 text-[#0F6E5C]" />
                      Registered Doctors at {snap.clinicName}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {snap.doctors.map((d) => (
                        <div
                          key={d.id}
                          className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold text-[#111C18]">{d.name}</div>
                              <div className="text-[#55635D]">
                                {d.specialty} · {d.qualification}
                              </div>
                            </div>
                            <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold capitalize text-[#0F6E5C] ring-1 ring-[#E2E6E1]">
                              {d.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-[#55635D]">
                            <span>{d.room}</span>
                            <span className="font-mono font-semibold text-[#111C18]">
                              Fee: ₹{d.baseFee}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(viewSection === 'overview' || viewSection === 'patients') && (
                  <div className="rounded-xl border border-[#E2E6E1] bg-white p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-[#111C18]">
                        <Users className="h-4 w-4 text-[#0F6E5C]" />
                        Patient Records — {snap.clinicName}
                      </h3>
                      <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#55635D]" />
                        <input
                          type="text"
                          value={patientSearch}
                          onChange={(e) => setPatientSearch(e.target.value)}
                          placeholder="Search token, patient, doctor..."
                          className="min-h-[36px] w-full rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] pl-8 pr-3 text-xs"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E2E6E1] text-[11px] font-semibold uppercase text-[#55635D]">
                            <th className="py-2 pr-3">Token</th>
                            <th className="py-2 pr-3">Patient</th>
                            <th className="py-2 pr-3">Doctor</th>
                            <th className="py-2 pr-3">Status / Stay</th>
                            <th className="py-2 pr-3">Diagnosis &amp; Note</th>
                            <th className="py-2 text-right">Bill</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E6E1]">
                          {filteredPatients.map((p) => (
                            <tr key={p.id}>
                              <td className="py-2.5 pr-3 font-mono font-bold text-[#0F6E5C]">
                                {p.tokenNumber}
                              </td>
                              <td className="py-2.5 pr-3">
                                <div className="font-semibold text-[#111C18]">{p.patientName}</div>
                                <div className="text-[11px] text-[#55635D]">
                                  {p.age}y {p.gender} · {p.phone}
                                </div>
                              </td>
                              <td className="py-2.5 pr-3 text-[#111C18]">
                                {selectedDoctorMap.get(p.doctorId) || p.doctorId}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span className="rounded border border-[#D4DAD2] bg-[#F7F8F6] px-2 py-0.5 text-[11px] font-medium uppercase">
                                  {p.status.replace('_', ' ')}
                                </span>
                                {p.inpatientDetails && (
                                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4E89]">
                                    <BedDouble className="h-3 w-3" />
                                    {p.inpatientDetails.category} · {p.inpatientDetails.admittedDate}{' '}
                                    ({p.inpatientDetails.admittedDay})
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 pr-3 max-w-[210px]">
                                <div className="text-[#111C18]">
                                  {p.diagnosis || p.chiefComplaint}
                                </div>
                                {p.patientNote && (
                                  <div className="text-[11px] text-[#9A4F1B]">
                                    Note: {p.patientNote}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 text-right font-mono font-semibold">
                                ₹{p.billAmount}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D4DAD2] bg-white p-8 text-center">
                <div className="font-mono text-sm font-bold text-[#0F6E5C]">
                  {selectedHospital.hospitalId}
                </div>
                <p className="mt-1 text-sm font-semibold text-[#111C18]">
                  Awaiting live sync from Clinic Portal
                </p>
                <p className="mt-1 text-xs text-[#55635D]">
                  In the Clinic App&apos;s Doctor Admin &rarr; Settings, confirm Hospital ID{' '}
                  <span className="font-mono font-semibold">{selectedHospital.hospitalId}</span> and click &ldquo;Sync Now&rdquo;.
                </p>
              </div>
            )
          ) : (
            <div className="rounded-xl border border-dashed border-[#D4DAD2] bg-white p-8 text-center text-sm text-[#55635D]">
              Add a hospital using its Unique Hospital ID on the left to view live doctors and patient records.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
