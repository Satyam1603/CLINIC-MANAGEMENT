import {
  ClinicState,
  DoctorProfile,
  PatientRecord,
  RegisteredHospitalSummary,
} from '../types/clinic';
import { createInitialClinicState, getTodayISO } from '../data/seedData';

const REGISTRY_KEY = 'thorat_clinic_registry_v1';
const TENANT_PREFIX = 'thorat_clinic_tenant_';
const CHANNEL_NAME = 'thorat_clinic_sync_v3';

export function getOwnerApiBaseUrl(): string {
  return (
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_OWNER_API_URL ||
    'http://127.0.0.1:4100'
  ).replace(/\/+$/, '');
}

let broadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
} catch {
  broadcastChannel = null;
}

export function sanitizeSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '');
}

export function normalizePhoneDigits(phone: string): string {
  return String(phone || '').replace(/[^\d]/g, '').slice(-10);
}

export function updateLocalHospitalPassword(slug: string, newPassword: string): void {
  const cleanSlug = sanitizeSlug(slug);
  if (!cleanSlug) return;

  const reg = loadHospitalRegistry();
  const idx = reg.findIndex((h) => h.slug.toLowerCase() === cleanSlug);
  if (idx >= 0) {
    reg[idx] = { ...reg[idx], loginPassword: newPassword };
    saveHospitalRegistry(reg);
  }

  const localState = loadClinicState(cleanSlug);
  if (localState) {
    saveClinicState(
      {
        ...localState,
        settings: {
          ...localState.settings,
          loginPassword: newPassword,
        },
      },
      true,
      cleanSlug
    );
  }
}

export function getClinicSlugFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('clinic');
  if (querySlug) {
    const clean = sanitizeSlug(querySlug);
    return clean || null;
  }
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (!path || path === 'index.html') return null;
  const firstSegment = path.split('/')[0];
  return sanitizeSlug(firstSegment) || null;
}

export function buildClinicShareUrl(slug: string): string {
  return `${window.location.origin}/${sanitizeSlug(slug)}`;
}

export function buildPatientPortalUrl(slug: string): string {
  const base =
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_PATIENT_PORTAL_URL ||
    'http://127.0.0.1:5175';
  return `${base.replace(/\/+$/, '')}/${sanitizeSlug(slug)}`;
}

function getTenantStorageKey(slug: string): string {
  return `${TENANT_PREFIX}${sanitizeSlug(slug)}_v1`;
}

function normalizeDoctorCredentials(doc: DoctorProfile, fallbackPass = 'Doctor@2026'): DoctorProfile {
  if (doc.loginId && doc.loginPassword) return doc;
  const derivedId =
    doc.id === 'doc-ananya'
      ? 'ananya'
      : doc.id === 'doc-kabir'
      ? 'kabir'
      : sanitizeSlug(doc.name.replace(/^Dr\.?\s*/i, '')) || doc.id;
  const derivedPass =
    doc.id === 'doc-ananya'
      ? 'Ananya@2026'
      : doc.id === 'doc-kabir'
      ? 'Kabir@2026'
      : fallbackPass;
  return {
    ...doc,
    loginId: doc.loginId || derivedId,
    loginPassword: doc.loginPassword || derivedPass,
  };
}

export function loadHospitalRegistry(): RegisteredHospitalSummary[] {
  try {
    const raw = localStorage.getItem(REGISTRY_KEY);
    if (!raw) {
      const defaultState = createInitialClinicState();
      const seedEntry: RegisteredHospitalSummary = {
        slug: defaultState.settings.clinicSlug,
        hospitalId: defaultState.settings.hospitalId,
        clinicName: defaultState.settings.clinicName,
        clinicAddress: defaultState.settings.clinicAddress,
        clinicPhone: defaultState.settings.clinicPhone,
        clinicEmail: defaultState.settings.clinicEmail,
        gstOrRegNo: defaultState.settings.gstOrRegNo,
        loginUsername: defaultState.settings.loginUsername,
        loginPassword: defaultState.settings.loginPassword,
        registeredAt: defaultState.settings.hospitalRegisteredAt,
      };
      localStorage.setItem(REGISTRY_KEY, JSON.stringify([seedEntry]));
      localStorage.setItem(getTenantStorageKey(seedEntry.slug), JSON.stringify(defaultState));
      return [seedEntry];
    }
    const parsed = JSON.parse(raw) as RegisteredHospitalSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHospitalRegistry(entries: RegisteredHospitalSummary[]): void {
  try {
    localStorage.setItem(REGISTRY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

export function loadClinicState(slug = 'thoratclinic'): ClinicState | null {
  const cleanSlug = sanitizeSlug(slug) || 'thoratclinic';
  loadHospitalRegistry();

  const key = getTenantStorageKey(cleanSlug);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      if (cleanSlug === 'thoratclinic') {
        const seed = createInitialClinicState();
        localStorage.setItem(key, JSON.stringify(seed));
        return seed;
      }
      return null;
    }
    const parsed = JSON.parse(raw) as ClinicState;
    if (!parsed || !Array.isArray(parsed.doctors) || !Array.isArray(parsed.appointments)) {
      return null;
    }
    const fallbackPass = parsed.settings?.loginPassword || 'Doctor@2026';
    return {
      ...parsed,
      doctors: parsed.doctors.map((d) => normalizeDoctorCredentials(d, fallbackPass)),
    };
  } catch {
    return null;
  }
}

export function saveClinicState(state: ClinicState, broadcast = true, slug?: string): void {
  const cleanSlug = sanitizeSlug(slug || state.settings.clinicSlug || 'thoratclinic');
  try {
    localStorage.setItem(getTenantStorageKey(cleanSlug), JSON.stringify(state));
    const reg = loadHospitalRegistry();
    const idx = reg.findIndex((h) => h.slug === cleanSlug);
    if (idx >= 0) {
      reg[idx] = {
        ...reg[idx],
        hospitalId: state.settings.hospitalId,
        clinicName: state.settings.clinicName,
        clinicAddress: state.settings.clinicAddress,
        clinicPhone: state.settings.clinicPhone,
        clinicEmail: state.settings.clinicEmail,
        gstOrRegNo: state.settings.gstOrRegNo,
        loginUsername: state.settings.loginUsername,
        loginPassword: state.settings.loginPassword,
      };
      saveHospitalRegistry(reg);
    }
    if (broadcast && broadcastChannel) {
      broadcastChannel.postMessage({ type: 'STATE_UPDATED', slug: cleanSlug, updatedAt: Date.now() });
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function subscribeClinicSync(
  slug: string,
  onUpdate: (state: ClinicState) => void
): () => void {
  const cleanSlug = sanitizeSlug(slug);
  const key = getTenantStorageKey(cleanSlug);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === key) {
      const next = loadClinicState(cleanSlug);
      if (next) onUpdate(next);
    }
  };
  const handleChannel = (ev: MessageEvent) => {
    if (!ev.data?.slug || ev.data.slug === cleanSlug) {
      const next = loadClinicState(cleanSlug);
      if (next) onUpdate(next);
    }
  };

  window.addEventListener('storage', handleStorage);
  broadcastChannel?.addEventListener('message', handleChannel);

  return () => {
    window.removeEventListener('storage', handleStorage);
    broadcastChannel?.removeEventListener('message', handleChannel);
  };
}

export async function registerNewHospital(payload: {
  clinicName: string;
  slug: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicEmail: string;
  gstOrRegNo: string;
  doctorWhatsapp: string;
  loginUsername: string;
  loginPassword: string;
  primaryDoctorName: string;
  primaryDoctorSpecialty: string;
  primaryDoctorFee: number;
  primaryDoctorLoginId: string;
  primaryDoctorPassword: string;
  ownerToolSyncUrl: string;
}): Promise<{ summary: RegisteredHospitalSummary; state: ClinicState; syncedToAdmin: boolean }> {
  const cleanSlug = sanitizeSlug(payload.slug) || sanitizeSlug(payload.clinicName) || `clinic${Date.now()}`;
  const hospitalId = generateUniqueHospitalId(payload.clinicName);
  const nowIso = new Date().toISOString();

  const summary: RegisteredHospitalSummary = {
    slug: cleanSlug,
    hospitalId,
    clinicName: payload.clinicName.trim(),
    clinicAddress: payload.clinicAddress.trim(),
    clinicPhone: payload.clinicPhone.trim(),
    clinicEmail: payload.clinicEmail.trim(),
    gstOrRegNo: payload.gstOrRegNo.trim() || `REG/${cleanSlug.toUpperCase()}/2026`,
    loginUsername: payload.loginUsername.trim(),
    loginPassword: payload.loginPassword,
    registeredAt: nowIso,
  };

  const docPrefix =
    payload.primaryDoctorName
      .replace(/^Dr\.?\s*/i, '')
      .trim()
      .charAt(0)
      .toUpperCase() || 'A';

  const primaryLoginId =
    payload.primaryDoctorLoginId.trim().toLowerCase() ||
    sanitizeSlug(payload.primaryDoctorName.replace(/^Dr\.?\s*/i, '')) ||
    'doctor1';

  const newState: ClinicState = {
    doctors: [
      {
        id: `doc-${Date.now()}`,
        name: payload.primaryDoctorName.trim() || 'Dr. Chief Consultant',
        specialty: payload.primaryDoctorSpecialty.trim() || 'General & Multispeciality Care',
        qualification: 'MBBS, MD',
        regNo: `MMC-2026-${Math.floor(10000 + Math.random() * 89999)}`,
        room: 'Suite 101 · Ground Floor',
        avgConsultMins: 15,
        baseFee: Math.max(0, payload.primaryDoctorFee || 600),
        whatsappNumber: payload.doctorWhatsapp.trim() || payload.clinicPhone.trim(),
        status: 'available',
        statusNote: 'Ready for OPD consultations',
        tokenPrefix: docPrefix,
        loginId: primaryLoginId,
        loginPassword: payload.primaryDoctorPassword || payload.loginPassword,
      },
    ],
    appointments: [],
    settings: {
      hospitalId,
      clinicSlug: cleanSlug,
      loginUsername: summary.loginUsername,
      loginPassword: summary.loginPassword,
      hospitalRegisteredAt: nowIso,
      ownerToolSyncUrl: payload.ownerToolSyncUrl.trim() || `${getOwnerApiBaseUrl()}/api/sync`,
      autoSyncToOwnerTool: true,
      clinicName: summary.clinicName,
      clinicTagline: 'Automated OPD Queue · Inpatient Wards & 12 AM Clinical Desk',
      clinicAddress: summary.clinicAddress,
      clinicPhone: summary.clinicPhone,
      clinicEmail: summary.clinicEmail,
      gstOrRegNo: summary.gstOrRegNo,
      doctorWhatsapp: payload.doctorWhatsapp.trim() || payload.clinicPhone.trim(),
      autoMidnightDispatch: true,
      midnightDispatchTime: '00:00',
      whatsappMode: 'wa_link',
      webhookUrl: '',
      webhookToken: '',
      clearQueueAfterMidnightExport: false,
    },
    eodDispatchHistory: [],
  };

  const reg = loadHospitalRegistry().filter((h) => h.slug !== cleanSlug);
  reg.push(summary);
  saveHospitalRegistry(reg);
  localStorage.setItem(getTenantStorageKey(cleanSlug), JSON.stringify(newState));

  let syncedToAdmin = false;
  const baseUrl = newState.settings.ownerToolSyncUrl.replace(/\/api\/sync\/?$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/clinics/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary, state: newState }),
    });
    syncedToAdmin = res.ok;
  } catch {
    syncedToAdmin = false;
  }

  return { summary, state: newState, syncedToAdmin };
}

export async function fetchRemoteClinicState(
  slug: string,
  ownerBaseUrl = getOwnerApiBaseUrl()
): Promise<ClinicState | null> {
  try {
    const res = await fetch(`${ownerBaseUrl}/api/clinics/${encodeURIComponent(sanitizeSlug(slug))}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.state && data?.summary) {
      const fallbackPass = data.state?.settings?.loginPassword || 'Doctor@2026';
      const normalizedState: ClinicState = {
        ...data.state,
        doctors: (data.state.doctors || []).map((d: DoctorProfile) =>
          normalizeDoctorCredentials(d, fallbackPass)
        ),
      };
      const reg = loadHospitalRegistry().filter((h) => h.slug !== data.summary.slug);
      reg.push(data.summary);
      saveHospitalRegistry(reg);
      localStorage.setItem(getTenantStorageKey(data.summary.slug), JSON.stringify(normalizedState));
      return normalizedState;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchRemoteClinicAppointments(
  slug: string,
  ownerBaseUrl = getOwnerApiBaseUrl()
): Promise<PatientRecord[] | null> {
  try {
    const res = await fetch(`${ownerBaseUrl}/api/clinics/${encodeURIComponent(sanitizeSlug(slug))}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data?.state?.appointments)) {
      return data.state.appointments as PatientRecord[];
    }
    return null;
  } catch {
    return null;
  }
}

export function generateNextToken(
  appointments: PatientRecord[],
  doctor: DoctorProfile,
  date: string
): { tokenNumber: string; tokenOrder: number } {
  const dateAppointments = appointments.filter((a) => a.appointmentDate === date);
  const maxOrder = dateAppointments.reduce((max, a) => Math.max(max, a.tokenOrder), 0);
  const nextOrder = maxOrder + 1;
  const padded = String(nextOrder).padStart(2, '0');
  return {
    tokenNumber: `${doctor.tokenPrefix}-${padded}`,
    tokenOrder: nextOrder,
  };
}

export function generateUniqueHospitalId(clinicName: string): string {
  const prefix =
    clinicName
      .replace(/[^A-Za-z]/g, '')
      .toUpperCase()
      .slice(0, 6) || 'CLINIC';
  const rand = Math.floor(1000 + Math.random() * 9000);
  const timePart = String(Date.now()).slice(-3);
  return `${prefix}-${rand}${timePart}-HOSP`;
}

export async function syncHospitalSnapshotToOwnerTool(state: ClinicState): Promise<boolean> {
  if (!state.settings.autoSyncToOwnerTool || !state.settings.ownerToolSyncUrl.trim()) {
    return false;
  }
  try {
    const res = await fetch(state.settings.ownerToolSyncUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hospitalId: state.settings.hospitalId,
        clinicSlug: state.settings.clinicSlug,
        clinicName: state.settings.clinicName,
        clinicAddress: state.settings.clinicAddress,
        clinicPhone: state.settings.clinicPhone,
        clinicEmail: state.settings.clinicEmail,
        gstOrRegNo: state.settings.gstOrRegNo,
        registeredAt: state.settings.hospitalRegisteredAt,
        syncedAt: new Date().toISOString(),
        doctors: state.doctors,
        appointments: state.appointments,
        settings: state.settings,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function getDoctorQueueTelemetry(
  appointments: PatientRecord[],
  doctor: DoctorProfile,
  date: string = getTodayISO()
) {
  const todayList = appointments
    .filter((a) => a.doctorId === doctor.id && a.appointmentDate === date)
    .sort((a, b) => a.tokenOrder - b.tokenOrder);

  const inConsultation = todayList.find((a) => a.status === 'in_consultation') || null;
  const waitingList = todayList.filter((a) => a.status === 'waiting');
  const holdList = todayList.filter((a) => a.status === 'late' || a.status === 'review_later');
  const admittedList = todayList.filter((a) => a.status === 'admitted');
  const completedList = todayList.filter((a) => a.status === 'completed');
  const cancelledList = todayList.filter((a) => a.status === 'cancelled');

  const currentToken = inConsultation
    ? inConsultation.tokenNumber
    : waitingList[0]?.tokenNumber || completedList[completedList.length - 1]?.tokenNumber || `${doctor.tokenPrefix}-00`;

  const ongoingOffset = inConsultation ? Math.ceil(doctor.avgConsultMins * 0.5) : 0;
  const nextAvailableWaitMins = ongoingOffset + waitingList.length * doctor.avgConsultMins;

  return {
    todayList,
    inConsultation,
    waitingList,
    holdList,
    admittedList,
    completedList,
    cancelledList,
    currentToken,
    waitingCount: waitingList.length,
    nextAvailableWaitMins,
  };
}

export function formatCurrencyINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function getDayNameFromISO(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-US', { weekday: 'long' });
}

export function compressImageToDataUrl(file: File, maxWidth = 1000, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Failed to load prescription image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
