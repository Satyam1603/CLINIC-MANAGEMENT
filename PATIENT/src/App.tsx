import { useCallback, useEffect, useState } from 'react';
import { Activity, LogOut, Mail, MapPin, Phone, User } from 'lucide-react';
import { PatientSession, PublicClinicData, WhatsAppLogEntry } from './types/patient';
import {
  appendPatientWhatsAppLog,
  fetchPublicClinic,
  getClinicSlugFromUrl,
  updatePatientFollowUp,
} from './utils/patientStore';
import { PatientLogin } from './components/PatientLogin';
import { PatientPortal } from './components/PatientPortal';

const SESSION_KEY = 'patient_portal_session_v1';

export function App() {
  const urlSlug = getClinicSlugFromUrl();
  const [session, setSession] = useState<PatientSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PatientSession;
      if (!parsed?.patientName || !parsed?.phone) return null;
      if (urlSlug && parsed.clinicSlug !== urlSlug) {
        return { ...parsed, clinicSlug: urlSlug };
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [clinicData, setClinicData] = useState<PublicClinicData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [notFoundSlug, setNotFoundSlug] = useState<string | null>(null);

  const loadClinic = useCallback(async (activeSession: PatientSession) => {
    const res = await fetchPublicClinic(activeSession.clinicSlug, activeSession.phone);
    if (res.notFound) {
      setClinicData(null);
      setNotFoundSlug(activeSession.clinicSlug);
      return;
    }
    setNotFoundSlug(null);
    if (res.data) {
      setClinicData(res.data);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    setLoading(true);
    void loadClinic(session).finally(() => setLoading(false));
    const timer = setInterval(() => void loadClinic(session), 4000);
    return () => clearInterval(timer);
  }, [session, loadClinic]);

  useEffect(() => {
    if (clinicData?.settings.clinicName) {
      document.title = `${clinicData.settings.clinicName} — Patient Portal`;
    } else {
      document.title = 'Patient Portal — Sign In';
    }
  }, [clinicData?.settings.clinicName]);

  const handleStartSession = (next: PatientSession) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    setNotFoundSlug(null);
    setSession(next);
  };

  const handleSignOut = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setClinicData(null);
  };

  if (!session || notFoundSlug) {
    return (
      <PatientLogin
        urlSlug={urlSlug}
        errorNotice={
          notFoundSlug
            ? `Clinic "${notFoundSlug}" was not found. Please verify the clinic link code and try again.`
            : undefined
        }
        onStartSession={handleStartSession}
      />
    );
  }

  if (loading && !clinicData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8F6] text-sm text-[#55635D]">
        Opening Patient Portal...
      </div>
    );
  }

  if (!clinicData) {
    return (
      <PatientLogin
        urlSlug={urlSlug}
        errorNotice="Could not load clinic details. Please try again."
        onStartSession={handleStartSession}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8F6] text-[#111C18]">
      {/* Patient-Only Header (Zero Doctor Portal Links) */}
      <header className="sticky top-0 z-40 border-b border-[#E2E6E1] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F6E5C] text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="font-display text-sm font-bold text-[#111C18] sm:text-base">
                {clinicData.settings.clinicName}
              </div>
              <div className="text-[11px] text-[#55635D]">Patient Booking &amp; Live Queue Portal</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] px-3 text-xs">
              <User className="h-3.5 w-3.5 text-[#0F6E5C]" />
              <span className="font-semibold text-[#111C18]">{session.patientName}</span>
              <span className="font-mono text-[#55635D]">{session.phone}</span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#55635D] hover:border-[#B9382C] hover:text-[#B9382C]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch Patient
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <PatientPortal
          session={session}
          doctors={clinicData.doctors}
          appointments={clinicData.appointments}
          settings={clinicData.settings}
          onRefreshData={() => loadClinic(session)}
          onUpdateFollowUp={async (aptId, fDate, fTime, fNote) => {
            await updatePatientFollowUp(session.clinicSlug, aptId, session.phone, fDate, fTime, fNote);
            await loadClinic(session);
          }}
          onAppendWhatsAppLog={async (aptId: string, entry: WhatsAppLogEntry) => {
            await appendPatientWhatsAppLog(session.clinicSlug, aptId, session.phone, entry);
            await loadClinic(session);
          }}
        />
      </main>

      <footer className="mt-10 border-t border-[#E2E6E1] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[#55635D] sm:px-6">
          <div>
            <span className="font-semibold text-[#111C18]">{clinicData.settings.clinicName}</span> ·{' '}
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#0F6E5C]" />
              {clinicData.settings.clinicAddress}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <Phone className="h-3.5 w-3.5 text-[#0F6E5C]" />
              {clinicData.settings.clinicPhone}
            </span>
            <span className="inline-flex items-center gap-1">
              <Mail className="h-3.5 w-3.5 text-[#0F6E5C]" />
              {clinicData.settings.clinicEmail}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
