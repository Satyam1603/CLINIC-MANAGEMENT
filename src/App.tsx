import { useCallback, useEffect, useState } from 'react';
import { Activity, Building2, Mail, MapPin, Phone, RotateCcw, Shield, Users } from 'lucide-react';
import {
  ClinicSettings,
  ClinicState,
  DoctorProfile,
  DoctorStatus,
  PatientRecord,
} from './types/clinic';
import { createInitialClinicState, getTodayISO } from './data/seedData';
import {
  fetchRemoteClinicState,
  getClinicSlugFromUrl,
  loadClinicState,
  saveClinicState,
  subscribeClinicSync,
  syncHospitalSnapshotToOwnerTool,
} from './utils/clinicStore';
import {
  buildDoctorEodSummaryText,
  dispatchWhatsAppMessage,
  exportDailyExcelWorkbook,
} from './utils/whatsappAndExcel';
import { PatientPortal } from './components/PatientPortal';
import { DoctorLogin } from './components/DoctorLogin';
import { DoctorConsole } from './components/DoctorConsole';
import { HospitalPortalGateway } from './components/HospitalPortalGateway';

export function App() {
  const [activeSlug, setActiveSlug] = useState<string | null>(() => getClinicSlugFromUrl());
  const [state, setState] = useState<ClinicState | null>(() => {
    const slug = getClinicSlugFromUrl();
    return slug ? loadClinicState(slug) : null;
  });
  const [checkingRemote, setCheckingRemote] = useState<boolean>(false);
  const [route, setRoute] = useState<'patient' | 'doctor'>('patient');
  const [loggedInDoctorId, setLoggedInDoctorId] = useState<string | null>(null);

  const enterClinicBySlug = useCallback((slug: string) => {
    const clean = slug.trim().toLowerCase();
    window.history.pushState({}, '', `/${clean}`);
    setActiveSlug(clean);
    setLoggedInDoctorId(null);
    setRoute('patient');
    const loaded = loadClinicState(clean);
    setState(loaded);
  }, []);

  const exitToGateway = useCallback(() => {
    window.history.pushState({}, '', '/');
    setActiveSlug(null);
    setState(null);
    setLoggedInDoctorId(null);
  }, []);

  // Handle browser back/forward navigation across clinic URLs
  useEffect(() => {
    const onPopState = () => {
      const slug = getClinicSlugFromUrl();
      setActiveSlug(slug);
      setLoggedInDoctorId(null);
      setState(slug ? loadClinicState(slug) : null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // If visiting a clinic link in a fresh browser, try fetching from Owner sync server
  useEffect(() => {
    if (!activeSlug || state) return;
    setCheckingRemote(true);
    fetchRemoteClinicState(activeSlug)
      .then((remote) => {
        if (remote) setState(remote);
      })
      .finally(() => setCheckingRemote(false));
  }, [activeSlug, state]);

  // Update browser tab title to match the active clinic
  useEffect(() => {
    if (state?.settings.clinicName) {
      document.title = `${state.settings.clinicName} — Automated Queue, Booking & Clinical Desk`;
    } else {
      document.title = 'Hospital Portal Gateway — Multi-Clinic Launchpad';
    }
  }, [state?.settings.clinicName]);

  // Persist changes locally for the active clinic slug & sync to Owner Monitor Tool
  const updateState = useCallback(
    (updater: (prev: ClinicState) => ClinicState) => {
      if (!activeSlug) return;
      setState((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        saveClinicState(next, true, activeSlug);
        void syncHospitalSnapshotToOwnerTool(next);
        return next;
      });
    },
    [activeSlug]
  );

  useEffect(() => {
    if (!activeSlug) return;
    const current = loadClinicState(activeSlug);
    if (current) void syncHospitalSnapshotToOwnerTool(current);
    return subscribeClinicSync(activeSlug, (synced) => {
      setState(synced);
    });
  }, [activeSlug]);

  const handleMidnightDispatch = useCallback(
    async (manual = false, targetDate?: string) => {
      if (!state) return;
      const reportDate = targetDate || getTodayISO();
      const excelFileName = exportDailyExcelWorkbook(
        state.appointments,
        state.doctors,
        state.settings,
        reportDate
      );
      const summaryText = buildDoctorEodSummaryText(
        state.appointments,
        state.settings,
        reportDate
      );

      const log = await dispatchWhatsAppMessage(
        state.settings.doctorWhatsapp,
        summaryText,
        'eod_report',
        state.settings,
        manual || state.settings.whatsappMode === 'wa_link'
      );

      const dayRecords = state.appointments.filter((a) => a.appointmentDate === reportDate);
      const totalRevenue = dayRecords
        .filter((a) => a.status === 'completed')
        .reduce((sum, a) => sum + (a.billAmount || 0), 0);

      updateState((prev) => ({
        ...prev,
        appointments: prev.settings.clearQueueAfterMidnightExport
          ? prev.appointments.filter((a) => a.appointmentDate !== reportDate)
          : prev.appointments,
        settings: {
          ...prev.settings,
          lastEodDispatchedDate: reportDate,
        },
        eodDispatchHistory: [
          {
            id: `eod-${Date.now()}`,
            date: reportDate,
            dispatchedAt: new Date().toISOString(),
            patientCount: dayRecords.length,
            totalRevenue,
            channel: log.deliveryMode,
            excelFileName,
          },
          ...prev.eodDispatchHistory,
        ].slice(0, 14),
      }));
    },
    [state, updateState]
  );

  // Midnight (after 12:00 AM) automatic rollover scheduler
  useEffect(() => {
    if (!state?.settings.autoMidnightDispatch) return;

    const checkMidnightRollover = () => {
      const now = new Date();
      const hour = now.getHours();
      const minute = now.getMinutes();
      if (hour === 0 && minute <= 10) {
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        const yISO = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(
          2,
          '0'
        )}-${String(yesterday.getDate()).padStart(2, '0')}`;

        const hasYesterdayRecords = state.appointments.some((a) => a.appointmentDate === yISO);
        if (hasYesterdayRecords && state.settings.lastEodDispatchedDate !== yISO) {
          void handleMidnightDispatch(false, yISO);
        }
      }
    };

    const interval = setInterval(checkMidnightRollover, 30000);
    return () => clearInterval(interval);
  }, [state, handleMidnightDispatch]);

  // If on root `/` or unregistered clinic link -> show Hospital Portal Gateway
  if (!activeSlug) {
    return <HospitalPortalGateway onEnterClinic={enterClinicBySlug} />;
  }

  if (!state) {
    if (checkingRemote) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8F6] text-sm text-[#55635D]">
          Loading clinic portal for <span className="ml-1 font-mono font-semibold">/{activeSlug}</span>...
        </div>
      );
    }
    return (
      <HospitalPortalGateway
        missingSlugNotice={activeSlug}
        onEnterClinic={enterClinicBySlug}
      />
    );
  }

  const handleBookAppointment = (newRecord: PatientRecord) => {
    updateState((prev) => ({
      ...prev,
      appointments: [...prev.appointments, newRecord],
    }));
  };

  const handleUpdateFollowUp = (
    appointmentId: string,
    followUpDate: string,
    followUpTime: string,
    followUpInstructions: string
  ) => {
    updateState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((apt) =>
        apt.id === appointmentId
          ? {
              ...apt,
              followUpDate,
              followUpTime,
              followUpInstructions: followUpInstructions || apt.followUpInstructions,
            }
          : apt
      ),
    }));
  };

  const handleAppendWhatsAppLog = (
    appointmentId: string,
    entry: PatientRecord['whatsappLog'][number]
  ) => {
    updateState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((apt) =>
        apt.id === appointmentId
          ? {
              ...apt,
              whatsappNotifiedAt: entry.timestamp,
              whatsappLog: [...apt.whatsappLog, entry],
            }
          : apt
      ),
    }));
  };

  const handleUpdateDoctorStatus = (
    doctorId: string,
    status: DoctorStatus,
    statusNote: string
  ) => {
    updateState((prev) => ({
      ...prev,
      doctors: prev.doctors.map((d) =>
        d.id === doctorId ? { ...d, status, statusNote } : d
      ),
    }));
  };

  const handleAddDoctor = (newDoctor: DoctorProfile) => {
    updateState((prev) => ({
      ...prev,
      doctors: [...prev.doctors, newDoctor],
    }));
  };

  const handleUpdateAppointment = (updated: PatientRecord) => {
    updateState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) => (a.id === updated.id ? updated : a)),
    }));
  };

  const handleUpdateSettings = (settings: ClinicSettings) => {
    updateState((prev) => ({
      ...prev,
      settings,
    }));
  };

  const handleResetDemo = () => {
    if (activeSlug !== 'thoratclinic') return;
    const fresh = createInitialClinicState();
    saveClinicState(fresh, true, 'thoratclinic');
    setState(fresh);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8F6] text-[#111C18]">
      {/* Top Clinical Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E2E6E1] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F6E5C] text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="font-display text-sm font-bold text-[#111C18] sm:text-base">
                {state.settings.clinicName}
              </div>
              <div className="text-[11px] text-[#55635D]">
                {state.settings.clinicTagline} ·{' '}
                <span className="font-mono text-[#0F6E5C]">/{state.settings.clinicSlug}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav
              aria-label="Primary Workspace Switcher"
              className="flex rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-1"
            >
              <button
                type="button"
                onClick={() => {
                  setRoute('patient');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  route === 'patient'
                    ? 'bg-white text-[#0F6E5C] shadow-xs ring-1 ring-[#E2E6E1]'
                    : 'text-[#55635D] hover:text-[#111C18]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Patient Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  setRoute('doctor');
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  route === 'doctor'
                    ? 'bg-white text-[#0F6E5C] shadow-xs ring-1 ring-[#E2E6E1]'
                    : 'text-[#55635D] hover:text-[#111C18]'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Doctor Admin
              </button>
            </nav>

            <button
              type="button"
              onClick={exitToGateway}
              title="Hospital Portal Login & Registration"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E2E6E1] bg-white px-2.5 text-xs font-medium text-[#55635D] hover:border-[#0F6E5C] hover:text-[#111C18]"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Hospital Portal</span>
            </button>

            {activeSlug === 'thoratclinic' && (
              <button
                type="button"
                onClick={handleResetDemo}
                title="Reset sample clinic data"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E2E6E1] bg-white px-2.5 text-xs font-medium text-[#55635D] hover:border-[#0F6E5C] hover:text-[#111C18]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Reset Demo</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {route === 'patient' ? (
          <PatientPortal
            doctors={state.doctors}
            appointments={state.appointments}
            settings={state.settings}
            onBookAppointment={handleBookAppointment}
            onUpdateFollowUp={handleUpdateFollowUp}
            onAppendWhatsAppLog={handleAppendWhatsAppLog}
          />
        ) : loggedInDoctorId ? (
          <DoctorConsole
            state={state}
            loggedInDoctorId={loggedInDoctorId}
            onSwitchDoctor={(docId) => setLoggedInDoctorId(docId)}
            onLogout={() => setLoggedInDoctorId(null)}
            onAddDoctor={handleAddDoctor}
            onAddOfflinePatient={handleBookAppointment}
            onUpdateDoctorStatus={handleUpdateDoctorStatus}
            onUpdateAppointment={handleUpdateAppointment}
            onUpdateSettings={handleUpdateSettings}
            onTriggerMidnightDispatch={(manual) => handleMidnightDispatch(manual)}
          />
        ) : (
          <DoctorLogin
            clinicName={state.settings.clinicName}
            doctors={state.doctors}
            expectedPin={state.settings.adminPin}
            expectedPassword={state.settings.loginPassword}
            onLoginSuccess={(docId) => setLoggedInDoctorId(docId)}
          />
        )}
      </main>

      {/* Clinical Footer */}
      <footer className="mt-10 border-t border-[#E2E6E1] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F6E5C] text-white">
                  <Activity className="h-4 w-4" />
                </div>
                <span className="font-display text-sm font-bold text-[#111C18]">
                  {state.settings.clinicName}
                </span>
              </div>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-[#55635D]">
                Automated OPD appointment queue, live wait telemetry, WhatsApp &amp; SMS booking passes, post-visit PDF prescriptions, and inpatient ward tracking.
              </p>
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#55635D]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#0F6E5C]" />
                  {state.settings.clinicAddress}
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111C18]">
                Clinic Desk &amp; Timings
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-[#55635D]">
                <li className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#0F6E5C]" />
                  {state.settings.clinicPhone}
                </li>
                <li className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#0F6E5C]" />
                  {state.settings.clinicEmail}
                </li>
                <li>Morning OPD: 09:30 AM – 01:30 PM</li>
                <li>Evening OPD: 04:30 PM – 08:30 PM</li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111C18]">
                Portal Navigation
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setRoute('patient');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="font-medium text-[#0F6E5C] hover:underline"
                  >
                    Patient Booking &amp; Live Queue
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setRoute('doctor');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="font-medium text-[#0F6E5C] hover:underline"
                  >
                    Doctor Admin Console
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={exitToGateway}
                    className="font-medium text-[#0F6E5C] hover:underline"
                  >
                    Hospital Portal Login / Register
                  </button>
                </li>
                <li className="text-[#55635D]">Reg. No: {state.settings.gstOrRegNo}</li>
              </ul>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E6E1] pt-4 text-[11px] text-[#55635D]">
            <span>
              &copy; {new Date().getFullYear()} {state.settings.clinicName}. All clinical rights reserved.
            </span>
            <span>Emergency Care: Visit reception immediately for trauma or chest pain.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
