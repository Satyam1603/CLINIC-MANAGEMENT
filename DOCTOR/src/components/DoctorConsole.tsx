import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  Link2,
  LogOut,
  MessageCircle,
  MessageSquareText,
  PauseCircle,
  Phone,
  Pill,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Stethoscope,
  Trash2,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  AppointmentStatus,
  BillLineItem,
  ClinicSettings,
  ClinicState,
  DoctorProfile,
  DoctorStatus,
  InpatientDetails,
  PatientRecord,
  PrescriptionItem,
} from '../types/clinic';
import {
  buildClinicShareUrl,
  buildPatientPortalUrl,
  compressImageToDataUrl,
  formatCurrencyINR,
  generateNextToken,
  generateUniqueHospitalId,
  getDoctorQueueTelemetry,
  syncHospitalSnapshotToOwnerTool,
} from '../utils/clinicStore';
import { getTodayISO } from '../data/seedData';
import {
  downloadAppointmentTicketPDF,
  downloadFollowUpPDF,
  downloadInvoicePDF,
  downloadPrescriptionPDF,
} from '../utils/pdfGenerator';
import {
  buildBookingSMSText,
  buildBookingWhatsAppText,
  buildDoctorEodSummaryText,
  buildLateAlertWhatsAppText,
  buildPostVisitWhatsAppText,
  dispatchSMSMessage,
  dispatchWhatsAppMessage,
  exportDailyExcelWorkbook,
} from '../utils/whatsappAndExcel';
import {
  AppointmentStatusBadge,
  DoctorStatusBadge,
  InpatientCategoryBadge,
} from './StatusBadges';
import {
  AddDoctorModal,
  AddOfflinePatientModal,
  AdmitInpatientModal,
} from './DoctorModals';

interface DoctorConsoleProps {
  state: ClinicState;
  loggedInDoctorId: string;
  onLogout: () => void;
  onAddDoctor: (newDoctor: DoctorProfile) => void;
  onAddOfflinePatient: (newRecord: PatientRecord) => void;
  onUpdateDoctorStatus: (doctorId: string, status: DoctorStatus, statusNote: string, whatsappNumber?: string) => void;
  onUpdateAppointment: (updated: PatientRecord) => void;
  onUpdateSettings: (settings: ClinicSettings) => void;
  onTriggerMidnightDispatch: (manual?: boolean, doctorId?: string) => Promise<void>;
}

const COMMON_RX_PRESETS: Omit<PrescriptionItem, 'id'>[] = [
  {
    medicine: 'Tab. Paracetamol 650 mg',
    dosage: '1 tablet',
    frequency: 'SOS / TDS',
    duration: '5 days',
    instructions: 'After meals',
  },
  {
    medicine: 'Cap. Pantoprazole 40 mg',
    dosage: '1 capsule',
    frequency: 'Once daily (Empty stomach)',
    duration: '7 days',
    instructions: '30 mins before breakfast',
  },
  {
    medicine: 'Tab. Azithromycin 500 mg',
    dosage: '1 tablet',
    frequency: 'Once daily',
    duration: '3 days',
    instructions: 'After lunch',
  },
];

export const DoctorConsole: React.FC<DoctorConsoleProps> = ({
  state,
  loggedInDoctorId,
  onLogout,
  onAddDoctor,
  onAddOfflinePatient,
  onUpdateDoctorStatus,
  onUpdateAppointment,
  onUpdateSettings,
  onTriggerMidnightDispatch,
}) => {
  const today = getTodayISO();
  const [activeTab, setActiveTab] = useState<'desk' | 'wards' | 'ledger' | 'colleagues' | 'automation'>('desk');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | AppointmentStatus>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [countdownText, setCountdownText] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showAddDoctorModal, setShowAddDoctorModal] = useState(false);
  const [showOfflinePatientModal, setShowOfflinePatientModal] = useState(false);
  const [admitModalPatient, setAdmitModalPatient] = useState<PatientRecord | null>(null);

  const activeDoctor = useMemo(
    () => state.doctors.find((d) => d.id === loggedInDoctorId) || state.doctors[0],
    [state.doctors, loggedInDoctorId]
  );

  // Strict per-doctor isolation: a doctor can ONLY access their own appointments
  const myAppointments = useMemo(
    () => state.appointments.filter((a) => a.doctorId === activeDoctor.id),
    [state.appointments, activeDoctor.id]
  );

  // Other doctors: exposed ONLY for their contact number and live note
  const otherDoctorsContactOnly = useMemo(
    () =>
      state.doctors
        .filter((d) => d.id !== activeDoctor.id)
        .map((d) => ({
          id: d.id,
          name: d.name,
          whatsappNumber: d.whatsappNumber,
          statusNote: d.statusNote,
        })),
    [state.doctors, activeDoctor.id]
  );

  const telemetry = useMemo(
    () => getDoctorQueueTelemetry(myAppointments, activeDoctor, today),
    [myAppointments, activeDoctor, today]
  );

  // Pick in-consultation patient by default, or selected one (strictly scoped to activeDoctor)
  const editingPatient = useMemo(() => {
    if (selectedPatientId) {
      const found = myAppointments.find((a) => a.id === selectedPatientId);
      if (found) return found;
    }
    return telemetry.inConsultation || telemetry.waitingList[0] || telemetry.todayList[0] || null;
  }, [selectedPatientId, myAppointments, telemetry]);

  // Local editable form state synced when editingPatient changes
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [bp, setBp] = useState('');
  const [pulse, setPulse] = useState('');
  const [temp, setTemp] = useState('');
  const [spo2, setSpo2] = useState('');
  const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([]);
  const [rxPhotoDataUrl, setRxPhotoDataUrl] = useState<string | undefined>(undefined);
  const [rxPhotoName, setRxPhotoName] = useState<string | undefined>(undefined);
  const [billItems, setBillItems] = useState<BillLineItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<PatientRecord['paymentStatus']>('Pending');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpTime, setFollowUpTime] = useState('10:30 AM');
  const [followUpInstructions, setFollowUpInstructions] = useState('');
  const [statusNoteDraft, setStatusNoteDraft] = useState(activeDoctor.statusNote);
  const [whatsappDraft, setWhatsappDraft] = useState(activeDoctor.whatsappNumber);

  useEffect(() => {
    setStatusNoteDraft(activeDoctor.statusNote);
    setWhatsappDraft(activeDoctor.whatsappNumber);
  }, [activeDoctor.id, activeDoctor.statusNote, activeDoctor.whatsappNumber]);

  useEffect(() => {
    if (!editingPatient) return;
    setDiagnosis(editingPatient.diagnosis || '');
    setClinicalNotes(editingPatient.clinicalNotes || '');
    setBp(editingPatient.vitals?.bp || '');
    setPulse(editingPatient.vitals?.pulse || '');
    setTemp(editingPatient.vitals?.temp || '');
    setSpo2(editingPatient.vitals?.spo2 || '');
    setPrescriptions(editingPatient.prescriptions || []);
    setRxPhotoDataUrl(editingPatient.prescriptionPhotoDataUrl);
    setRxPhotoName(editingPatient.prescriptionPhotoName);
    setBillItems(
      editingPatient.billItems.length > 0
        ? editingPatient.billItems
        : [{ id: `bi-${Date.now()}`, label: 'OPD Consultation Fee', amount: activeDoctor.baseFee }]
    );
    setDiscount(editingPatient.discount || 0);
    setPaymentStatus(editingPatient.paymentStatus || 'Pending');
    setFollowUpDate(editingPatient.followUpDate || '');
    setFollowUpTime(editingPatient.followUpTime || '10:30 AM');
    setFollowUpInstructions(editingPatient.followUpInstructions || '');
  }, [editingPatient?.id]);

  // Countdown until 12:00 AM midnight rollover
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      const diffMs = Math.max(0, midnight.getTime() - now.getTime());
      const hrs = Math.floor(diffMs / 3600000);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      setCountdownText(
        `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
      );
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const subtotal = billItems.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const netBillAmount = Math.max(0, subtotal - (Number(discount) || 0));

  const handleStartConsultation = (patient: PatientRecord) => {
    // If someone else is currently in consultation, keep or warn? Move previous in_consultation to review_later if unfinished so queue never gets stuck!
    const current = telemetry.inConsultation;
    if (current && current.id !== patient.id) {
      onUpdateAppointment({
        ...current,
        status: 'review_later',
      });
    }
    const updated: PatientRecord = {
      ...patient,
      status: 'in_consultation',
      consultStartedAt: patient.consultStartedAt || new Date().toISOString(),
    };
    onUpdateAppointment(updated);
    onUpdateDoctorStatus(activeDoctor.id, 'in_consultation', `Consulting Token ${patient.tokenNumber}`);
    setSelectedPatientId(patient.id);
    showToast(`Started consultation for ${patient.tokenNumber} (${patient.patientName})`);
  };

  const handleCallNext = () => {
    const next = telemetry.waitingList[0];
    if (!next) {
      showToast('No waiting patients in the queue.');
      return;
    }
    handleStartConsultation(next);
  };

  const handleMarkLateOrHold = async (
    patient: PatientRecord,
    targetStatus: 'late' | 'review_later' | 'cancelled',
    sendWhatsApp = false
  ) => {
    const updated: PatientRecord = {
      ...patient,
      status: targetStatus,
      lateMarkedAt: targetStatus === 'late' ? new Date().toISOString() : patient.lateMarkedAt,
    };

    if (sendWhatsApp && (targetStatus === 'late' || targetStatus === 'review_later')) {
      const text = buildLateAlertWhatsAppText(updated, activeDoctor, state.settings);
      const entry = await dispatchWhatsAppMessage(
        updated.phone,
        text,
        'late_notice',
        state.settings,
        true
      );
      updated.whatsappLog = [...updated.whatsappLog, entry];
    }

    onUpdateAppointment(updated);
    if (telemetry.inConsultation?.id === patient.id) {
      onUpdateDoctorStatus(activeDoctor.id, 'available', 'Ready for next patient');
    }
    showToast(
      `Token ${patient.tokenNumber} moved to ${targetStatus.replace('_', ' ').toUpperCase()}. Queue continues smoothly.`
    );
  };

  const handleRequeuePatient = (patient: PatientRecord) => {
    onUpdateAppointment({
      ...patient,
      status: 'waiting',
    });
    showToast(`Token ${patient.tokenNumber} restored to active waiting queue.`);
  };

  const buildEditedRecord = (markCompleted: boolean): PatientRecord | null => {
    if (!editingPatient) return null;
    const invNum =
      editingPatient.invoiceNumber ||
      `INV-${today.replace(/-/g, '')}-${editingPatient.tokenNumber}`;

    return {
      ...editingPatient,
      status: markCompleted ? 'completed' : editingPatient.status,
      completedAt: markCompleted ? new Date().toISOString() : editingPatient.completedAt,
      vitals: { bp, pulse, temp, spo2 },
      diagnosis: diagnosis.trim(),
      clinicalNotes: clinicalNotes.trim(),
      prescriptions,
      prescriptionPhotoDataUrl: rxPhotoDataUrl,
      prescriptionPhotoName: rxPhotoName,
      billItems,
      discount: Number(discount) || 0,
      billAmount: netBillAmount,
      paymentStatus,
      invoiceNumber: invNum,
      followUpDate: followUpDate || undefined,
      followUpTime: followUpDate ? followUpTime : undefined,
      followUpInstructions: followUpInstructions.trim() || undefined,
    };
  };

  const handleRxPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setRxPhotoDataUrl(compressed);
      setRxPhotoName(file.name);
      showToast(`Prescription photo "${file.name}" attached (ready for PDF & Excel).`);
    } catch {
      showToast('Could not read the selected image file.');
    }
    e.target.value = '';
  };

  const handleCreateOfflineWalkin = async (payload: {
    patientName: string;
    phone: string;
    age: number;
    gender: 'Female' | 'Male' | 'Other';
    chiefComplaint: string;
    patientNote: string;
    slot: string;
    startImmediately: boolean;
  }) => {
    const { tokenNumber, tokenOrder } = generateNextToken(
      state.appointments,
      activeDoctor,
      today
    );

    if (payload.startImmediately && telemetry.inConsultation) {
      onUpdateAppointment({
        ...telemetry.inConsultation,
        status: 'review_later',
      });
    }

    const newRecord: PatientRecord = {
      id: `apt-${Date.now()}`,
      tokenNumber,
      tokenOrder,
      patientName: payload.patientName,
      phone: payload.phone,
      age: payload.age,
      gender: payload.gender,
      doctorId: activeDoctor.id,
      visitType: 'Walk-in (Offline)',
      appointmentDate: today,
      appointmentSlot: payload.slot,
      chiefComplaint: payload.chiefComplaint,
      patientNote: payload.patientNote || undefined,
      registrationSource: 'offline_walkin',
      status: payload.startImmediately ? 'in_consultation' : 'waiting',
      bookedAt: new Date().toISOString(),
      consultStartedAt: payload.startImmediately ? new Date().toISOString() : undefined,
      prescriptions: [],
      billItems: [
        { id: `bi-${Date.now()}`, label: 'OPD Consultation Fee', amount: activeDoctor.baseFee },
      ],
      discount: 0,
      billAmount: activeDoctor.baseFee,
      paymentStatus: 'Pending',
      whatsappLog: [],
    };

    const waText = buildBookingWhatsAppText(
      newRecord,
      activeDoctor,
      state.settings,
      payload.startImmediately ? 0 : telemetry.nextAvailableWaitMins
    );
    const waEntry = await dispatchWhatsAppMessage(
      newRecord.phone,
      waText,
      'booking_confirmation',
      state.settings,
      false
    );
    newRecord.whatsappLog = [waEntry];

    onAddOfflinePatient(newRecord);
    if (payload.startImmediately) {
      onUpdateDoctorStatus(
        activeDoctor.id,
        'in_consultation',
        `Consulting Walk-in ${newRecord.tokenNumber}`
      );
      setSelectedPatientId(newRecord.id);
    }
    showToast(`Walk-in patient ${newRecord.patientName} registered as ${newRecord.tokenNumber}.`);
  };

  const handleConfirmAdmit = (patient: PatientRecord, details: InpatientDetails) => {
    const updated: PatientRecord = {
      ...patient,
      status: 'admitted',
      inpatientDetails: details,
    };
    onUpdateAppointment(updated);
    if (telemetry.inConsultation?.id === patient.id) {
      onUpdateDoctorStatus(activeDoctor.id, 'available', 'Ready for next OPD patient');
    }
    showToast(
      `${patient.tokenNumber} (${patient.patientName}) moved to ${details.category} (${details.admittedDate} · ${details.admittedDay} ${details.admittedTime}).`
    );
  };

  const handleCompleteAndNotify = async (triggerWhatsApp: boolean) => {
    const updated = buildEditedRecord(true);
    if (!updated) return;

    if (triggerWhatsApp) {
      const text = buildPostVisitWhatsAppText(updated, activeDoctor, state.settings);
      const entry = await dispatchWhatsAppMessage(
        updated.phone,
        text,
        'post_visit_summary',
        state.settings,
        true
      );
      updated.whatsappLog = [...updated.whatsappLog, entry];
      updated.whatsappNotifiedAt = new Date().toISOString();
    }

    onUpdateAppointment(updated);
    onUpdateDoctorStatus(activeDoctor.id, 'available', 'Completed consultation — ready for next');
    showToast(
      `Completed ${updated.tokenNumber} (${updated.patientName}) — Rx details sent to ${updated.phone}!`
    );
  };

  const handleSaveDraft = () => {
    const updated = buildEditedRecord(false);
    if (!updated) return;
    onUpdateAppointment(updated);
    showToast(`Saved clinical notes & billing for ${updated.tokenNumber}.`);
  };

  // Scoped Today Stats (Active Doctor ONLY)
  const todayAll = useMemo(
    () => myAppointments.filter((a) => a.appointmentDate === today),
    [myAppointments, today]
  );
  const completedCount = todayAll.filter((a) => a.status === 'completed').length;
  const waitingCount = todayAll.filter((a) => a.status === 'waiting').length;
  const holdCount = todayAll.filter(
    (a) => a.status === 'late' || a.status === 'review_later' || a.status === 'cancelled'
  ).length;
  const totalRevenue = todayAll
    .filter((a) => a.status === 'completed')
    .reduce((sum, a) => sum + (a.billAmount || 0), 0);

  const admittedPatients = useMemo(
    () =>
      myAppointments
        .filter((a) => a.status === 'admitted')
        .sort((a, b) => a.tokenOrder - b.tokenOrder),
    [myAppointments]
  );

  const filteredLedger = useMemo(() => {
    return myAppointments
      .filter((a) => {
        if (ledgerFilter !== 'all' && a.status !== ledgerFilter) return false;
        const q = ledgerSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          a.patientName.toLowerCase().includes(q) ||
          a.tokenNumber.toLowerCase().includes(q) ||
          (a.diagnosis || '').toLowerCase().includes(q) ||
          a.phone.includes(q)
        );
      })
      .sort((a, b) => a.tokenOrder - b.tokenOrder);
  }, [myAppointments, ledgerFilter, ledgerSearch]);

  return (
    <div className="space-y-6">
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-[#0F6E5C] bg-[#111C18] px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-[#4ADE80]" />
          {toastMessage}
        </div>
      )}

      {/* Doctor Admin Bar */}
      <section className="rounded-xl border border-[#E2E6E1] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#111C18]">
                  {activeDoctor.name}
                </h2>
                <DoctorStatusBadge status={activeDoctor.status} />
              </div>
              <p className="mt-1 text-xs text-[#55635D]">
                {activeDoctor.specialty} · {activeDoctor.room} · Login ID:{' '}
                <span className="font-mono font-semibold text-[#111C18]">{activeDoctor.loginId}</span> · Current Token:{' '}
                <span className="font-mono font-bold text-[#0F6E5C]">{telemetry.currentToken}</span> ·
                Hospital ID:{' '}
                <span className="rounded bg-[#F1F3EF] px-1.5 py-0.5 font-mono font-semibold text-[#111C18]">
                  {state.settings.hospitalId}
                </span>
              </p>
            </div>
          </div>

          {/* Doctor Availability Quick Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Update Doctor Availability"
              value={activeDoctor.status}
              onChange={(e) =>
                onUpdateDoctorStatus(
                  activeDoctor.id,
                  e.target.value as DoctorStatus,
                  statusNoteDraft
                )
              }
              className="h-10 rounded-lg border border-[#D4DAD2] bg-white px-3 py-0 text-xs font-semibold leading-10 text-[#111C18]"
            >
              <option value="available">Available Now</option>
              <option value="in_consultation">In Consultation</option>
              <option value="short_break">On Short Break</option>
              <option value="emergency_hold">Emergency Hold</option>
              <option value="off_duty">Off Duty</option>
            </select>
            <input
              type="text"
              value={statusNoteDraft}
              onChange={(e) => setStatusNoteDraft(e.target.value)}
              onBlur={() =>
                onUpdateDoctorStatus(activeDoctor.id, activeDoctor.status, statusNoteDraft, whatsappDraft)
              }
              placeholder="Live note (visible to colleagues & patients)..."
              className="h-10 w-full rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-3 text-xs text-[#111C18] sm:w-52"
            />
            <input
              type="tel"
              value={whatsappDraft}
              onChange={(e) => setWhatsappDraft(e.target.value)}
              onBlur={() =>
                onUpdateDoctorStatus(activeDoctor.id, activeDoctor.status, statusNoteDraft, whatsappDraft)
              }
              placeholder="My contact number"
              title="Your contact number (visible to colleague doctors)"
              className="h-10 w-full rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-3 font-mono text-xs text-[#111C18] sm:w-36"
            />
            <button
              type="button"
              onClick={() => setShowAddDoctorModal(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#0F6E5C] bg-[#E8F3F0] px-3 text-xs font-semibold text-[#0F6E5C] hover:bg-[#0F6E5C] hover:text-white"
            >
              <Stethoscope className="h-3.5 w-3.5" />
              + Add Doctor
            </button>
            <button
              type="button"
              onClick={() => setShowOfflinePatientModal(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F6E5C] px-3 text-xs font-semibold text-white hover:bg-[#0B5648]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              + Offline Patient
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#55635D] hover:border-[#B9382C] hover:text-[#B9382C]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Midnight Auto-Dispatch Banner */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#111C18]">
            <Clock className="h-4 w-4 text-[#0F6E5C]" />
            <span className="font-semibold">12:00 AM Zero-Server Dispatch:</span>
            <span className="font-mono font-semibold text-[#0F6E5C]">{countdownText}</span>
            <span className="text-[#55635D]">
              until automatic Excel + Doctor WhatsApp report ({state.settings.doctorWhatsapp})
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const file = exportDailyExcelWorkbook(
                  myAppointments,
                  [activeDoctor],
                  state.settings,
                  today
                );
                showToast(`Downloaded ${file}`);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C] hover:text-[#0F6E5C]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#1B7A4B]" />
              Export My Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={async () => {
                await onTriggerMidnightDispatch(true, activeDoctor.id);
                showToast('12:00 AM EOD Excel & WhatsApp summary triggered!');
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#111C18] px-3 text-xs font-semibold text-white hover:bg-[#0F6E5C]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Send EOD Excel + WhatsApp Now
            </button>
          </div>
        </div>
      </section>

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E6E1] bg-white p-4">
          <div className="text-xs font-medium text-[#55635D]">My Patients Today</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#111C18] tabular-nums">
            {todayAll.length}
          </div>
          <div className="mt-1 text-xs text-[#55635D]">
            {waitingCount} waiting · {completedCount} completed
          </div>
        </div>
        <div className="rounded-xl border border-[#E2E6E1] bg-white p-4">
          <div className="text-xs font-medium text-[#55635D]">Completed Consultations</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1B7A4B] tabular-nums">
            {completedCount}
          </div>
          <div className="mt-1 text-xs text-[#55635D]">PDF Rx &amp; Invoices issued</div>
        </div>
        <div className="rounded-xl border border-[#E2E6E1] bg-white p-4">
          <div className="text-xs font-medium text-[#55635D]">Late / Hold / Cancelled</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#C86D2D] tabular-nums">
            {holdCount}
          </div>
          <div className="mt-1 text-xs text-[#55635D]">Non-blocking queue holds</div>
        </div>
        <div className="rounded-xl border border-[#E2E6E1] bg-white p-4">
          <div className="text-xs font-medium text-[#55635D]">Billed Today</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#0F6E5C] tabular-nums">
            {formatCurrencyINR(totalRevenue)}
          </div>
          <div className="mt-1 text-xs text-[#55635D]">Included in 12 AM Excel sheet</div>
        </div>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E6E1] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('desk')}
          className={`min-h-[42px] rounded-lg px-4 text-sm font-semibold transition-colors ${
            activeTab === 'desk'
              ? 'bg-[#0F6E5C] text-white'
              : 'border border-[#E2E6E1] bg-white text-[#55635D] hover:text-[#111C18]'
          }`}
        >
          Queue &amp; Consultation Desk
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('wards')}
          className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-4 text-sm font-semibold transition-colors ${
            activeTab === 'wards'
              ? 'bg-[#1D4E89] text-white'
              : 'border border-[#E2E6E1] bg-white text-[#55635D] hover:text-[#111C18]'
          }`}
        >
          <BedDouble className="h-4 w-4" />
          Admit / ICU / Critical Wards ({admittedPatients.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`min-h-[42px] rounded-lg px-4 text-sm font-semibold transition-colors ${
            activeTab === 'ledger'
              ? 'bg-[#0F6E5C] text-white'
              : 'border border-[#E2E6E1] bg-white text-[#55635D] hover:text-[#111C18]'
          }`}
        >
          My Patient Ledger ({myAppointments.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('colleagues')}
          className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-4 text-sm font-semibold transition-colors ${
            activeTab === 'colleagues'
              ? 'bg-[#0F6E5C] text-white'
              : 'border border-[#E2E6E1] bg-white text-[#55635D] hover:text-[#111C18]'
          }`}
        >
          <Phone className="h-4 w-4" />
          Other Doctors (Number &amp; Note) ({otherDoctorsContactOnly.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('automation')}
          className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-4 text-sm font-semibold transition-colors ${
            activeTab === 'automation'
              ? 'bg-[#0F6E5C] text-white'
              : 'border border-[#E2E6E1] bg-white text-[#55635D] hover:text-[#111C18]'
          }`}
        >
          <Settings className="h-4 w-4" />
          12 AM WhatsApp &amp; Clinic Settings
        </button>
      </div>

      {/* TAB 1: Queue & Consultation Desk */}
      {activeTab === 'desk' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 5 Cols: Queue Control + Late/Hold Tray */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-[#E2E6E1] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E6E1] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#111C18]">Active OPD Queue</h2>
                  <p className="text-xs text-[#55635D]">
                    Mark late/absent patients to review later without pausing the line
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowOfflinePatientModal(true)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Walk-in
                  </button>
                  <button
                    type="button"
                    onClick={handleCallNext}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F6E5C] px-3 text-xs font-semibold text-white hover:bg-[#0B5648]"
                  >
                    Call Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Currently in Consultation */}
              <div className="mt-3">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F6E5C]">
                  In Consultation Now
                </div>
                {telemetry.inConsultation ? (
                  <div className="rounded-xl border border-[#A7D5C9] bg-[#E8F3F0] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#0B5648]">
                            {telemetry.inConsultation.tokenNumber}
                          </span>
                          <span className="text-sm font-semibold text-[#111C18]">
                            {telemetry.inConsultation.patientName}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#0B5648]/80">
                          {telemetry.inConsultation.chiefComplaint}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPatientId(telemetry.inConsultation!.id)}
                        className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-[#0F6E5C] ring-1 ring-[#A7D5C9]"
                      >
                        Open Rx
                      </button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleMarkLateOrHold(telemetry.inConsultation!, 'late', true)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#F2D3B8] bg-[#FDF3EB] px-2.5 py-1 text-[11px] font-semibold text-[#9A4F1B] hover:bg-[#fae7d8]"
                      >
                        <PauseCircle className="h-3 w-3" />
                        No-Show / Mark Late
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleMarkLateOrHold(telemetry.inConsultation!, 'review_later', false)
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#D4DAD2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#55635D] hover:text-[#111C18]"
                      >
                        Review Later
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdmitModalPatient(telemetry.inConsultation!)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#BDD5F5] bg-[#EBF3FD] px-2.5 py-1 text-[11px] font-semibold text-[#1D4E89]"
                      >
                        <BedDouble className="h-3 w-3" />
                        Admit / ICU / Critical
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#D4DAD2] bg-[#F7F8F6] p-3 text-xs text-[#55635D]">
                    No active consultation. Click &ldquo;Call Next&rdquo; or Start any waiting token.
                  </div>
                )}
              </div>

              {/* Waiting List */}
              <div className="mt-4">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#55635D]">
                  Waiting Queue ({telemetry.waitingList.length})
                </div>
                <div className="space-y-2">
                  {telemetry.waitingList.map((apt) => (
                    <div
                      key={apt.id}
                      className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-[#111C18] ring-1 ring-[#E2E6E1]">
                              {apt.tokenNumber}
                            </span>
                            <span className="text-sm font-semibold text-[#111C18]">
                              {apt.patientName}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#55635D]">
                            {apt.appointmentSlot} · {apt.chiefComplaint}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartConsultation(apt)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0F6E5C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B5648]"
                        >
                          <Play className="h-3 w-3" />
                          Start
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkLateOrHold(apt, 'late', true)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#F2D3B8] bg-[#FDF3EB] px-2.5 py-1 text-[11px] font-semibold text-[#9A4F1B]"
                        >
                          Mark Late
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkLateOrHold(apt, 'review_later', false)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D4DAD2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#55635D]"
                        >
                          Review Later
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkLateOrHold(apt, 'cancelled', false)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#F2C7C2] bg-[#FCEEEC] px-2.5 py-1 text-[11px] font-semibold text-[#8F281F]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
                  {telemetry.waitingList.length === 0 && (
                    <p className="text-xs text-[#55635D]">Waiting line is clear.</p>
                  )}
                </div>
              </div>

              {/* Late / Review Later Hold Tray */}
              <div className="mt-4 border-t border-[#E2E6E1] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A4F1B]">
                    Late / Review Later Hold Tray ({telemetry.holdList.length})
                  </span>
                </div>
                {telemetry.holdList.length > 0 ? (
                  <div className="space-y-2">
                    {telemetry.holdList.map((apt) => (
                      <div
                        key={apt.id}
                        className="rounded-lg border border-[#F2D3B8] bg-[#FDF3EB] p-3"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-mono text-xs font-bold text-[#9A4F1B]">
                              {apt.tokenNumber}
                            </span>{' '}
                            <span className="text-sm font-semibold text-[#111C18]">
                              {apt.patientName}
                            </span>
                            <div className="text-[11px] text-[#9A4F1B]">
                              Slot {apt.appointmentSlot} · {apt.phone}
                            </div>
                          </div>
                          <AppointmentStatusBadge status={apt.status} />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartConsultation(apt)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#111C18] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0F6E5C]"
                          >
                            <UserCheck className="h-3 w-3" />
                            Resume Now
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequeuePatient(apt)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#D4DAD2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111C18]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Move to Waiting
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkLateOrHold(apt, 'cancelled', false)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#F2C7C2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8F281F]"
                          >
                            <XCircle className="h-3 w-3" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#55635D]">No patients currently on hold.</p>
                )}
              </div>
            </div>
          </div>

          {/* Right 7 Cols: Active Consultation Workbench */}
          <div className="lg:col-span-7">
            {editingPatient ? (
              <div className="space-y-5 rounded-xl border border-[#E2E6E1] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E6E1] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#111C18] px-2 py-0.5 font-mono text-sm font-bold text-white">
                        {editingPatient.tokenNumber}
                      </span>
                      <h2 className="text-lg font-semibold text-[#111C18]">
                        {editingPatient.patientName}
                      </h2>
                      <AppointmentStatusBadge status={editingPatient.status} />
                    </div>
                    <p className="mt-1 text-xs text-[#55635D]">
                      {editingPatient.age} yrs · {editingPatient.gender} · {editingPatient.phone} ·{' '}
                      Complaint: <span className="font-medium text-[#111C18]">{editingPatient.chiefComplaint}</span>
                    </p>
                    {editingPatient.patientNote && (
                      <p className="mt-1 rounded bg-[#FDF3EB] px-2 py-1 text-[11px] text-[#9A4F1B]">
                        <span className="font-semibold">Patient Note:</span>{' '}
                        {editingPatient.patientNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAdmitModalPatient(editingPatient)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#BDD5F5] bg-[#EBF3FD] px-2.5 py-1.5 text-xs font-semibold text-[#1D4E89] hover:bg-[#dceafb]"
                    >
                      <BedDouble className="h-3.5 w-3.5" />
                      Admit / ICU / Critical
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadAppointmentTicketPDF(
                          editingPatient,
                          activeDoctor,
                          state.settings,
                          0
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 py-1.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                    >
                      Pass PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const rec = buildEditedRecord(false);
                        if (rec) downloadInvoicePDF(rec, activeDoctor, state.settings);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 py-1.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Invoice PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const rec = buildEditedRecord(false);
                        if (rec) downloadPrescriptionPDF(rec, activeDoctor, state.settings);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 py-1.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                    >
                      <Pill className="h-3.5 w-3.5" />
                      Rx PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const rec = buildEditedRecord(false);
                        if (rec) downloadFollowUpPDF(rec, activeDoctor, state.settings);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 py-1.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Follow-up PDF
                    </button>
                  </div>
                </div>

                {/* Vitals */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#55635D]">
                      BP (mmHg)
                    </label>
                    <input
                      type="text"
                      value={bp}
                      onChange={(e) => setBp(e.target.value)}
                      placeholder="120/80 mmHg"
                      className="min-h-[38px] w-full rounded-lg border border-[#D4DAD2] px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#55635D]">
                      Pulse (bpm)
                    </label>
                    <input
                      type="text"
                      value={pulse}
                      onChange={(e) => setPulse(e.target.value)}
                      placeholder="76 bpm"
                      className="min-h-[38px] w-full rounded-lg border border-[#D4DAD2] px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#55635D]">
                      Temp (°F)
                    </label>
                    <input
                      type="text"
                      value={temp}
                      onChange={(e) => setTemp(e.target.value)}
                      placeholder="98.6 °F"
                      className="min-h-[38px] w-full rounded-lg border border-[#D4DAD2] px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#55635D]">
                      SpO2 (%)
                    </label>
                    <input
                      type="text"
                      value={spo2}
                      onChange={(e) => setSpo2(e.target.value)}
                      placeholder="99%"
                      className="min-h-[38px] w-full rounded-lg border border-[#D4DAD2] px-2.5 text-xs"
                    />
                  </div>
                </div>

                {/* Diagnosis & Notes */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Clinical Diagnosis
                    </label>
                    <input
                      type="text"
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      placeholder="e.g. Acute Viral Pharyngitis"
                      className="min-h-[42px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                      Clinical Advice / Notes
                    </label>
                    <input
                      type="text"
                      value={clinicalNotes}
                      onChange={(e) => setClinicalNotes(e.target.value)}
                      placeholder="Hydration, rest, review labs if persistent"
                      className="min-h-[42px] w-full rounded-lg border border-[#D4DAD2] px-3 text-sm"
                    />
                  </div>
                </div>

                {/* Prescription Builder */}
                <div className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111C18]">
                      Prescription (Rx)
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {COMMON_RX_PRESETS.map((preset) => (
                        <button
                          key={preset.medicine}
                          type="button"
                          onClick={() =>
                            setPrescriptions((prev) => [
                              ...prev,
                              { ...preset, id: `rx-${Date.now()}-${Math.random()}` },
                            ])
                          }
                          className="rounded-md border border-[#D4DAD2] bg-white px-2 py-1 text-[11px] font-medium text-[#0F6E5C] hover:border-[#0F6E5C]"
                        >
                          + {preset.medicine.split(' ').slice(0, 2).join(' ')}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setPrescriptions((prev) => [
                            ...prev,
                            {
                              id: `rx-${Date.now()}`,
                              medicine: '',
                              dosage: '1 tablet',
                              frequency: 'Twice daily',
                              duration: '5 days',
                              instructions: 'After food',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-[#111C18] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <Plus className="h-3 w-3" />
                        Add Medicine
                      </button>
                    </div>
                  </div>

                  {prescriptions.length > 0 ? (
                    <div className="space-y-2">
                      {prescriptions.map((rx, idx) => (
                        <div
                          key={rx.id}
                          className="grid gap-2 rounded-lg border border-[#E2E6E1] bg-white p-2.5 sm:grid-cols-12"
                        >
                          <input
                            type="text"
                            placeholder="Medicine name"
                            value={rx.medicine}
                            onChange={(e) => {
                              const next = [...prescriptions];
                              next[idx] = { ...rx, medicine: e.target.value };
                              setPrescriptions(next);
                            }}
                            className="min-h-[36px] rounded border border-[#D4DAD2] px-2 text-xs sm:col-span-4"
                          />
                          <input
                            type="text"
                            placeholder="Dosage"
                            value={rx.dosage}
                            onChange={(e) => {
                              const next = [...prescriptions];
                              next[idx] = { ...rx, dosage: e.target.value };
                              setPrescriptions(next);
                            }}
                            className="min-h-[36px] rounded border border-[#D4DAD2] px-2 text-xs sm:col-span-2"
                          />
                          <input
                            type="text"
                            placeholder="Frequency"
                            value={rx.frequency}
                            onChange={(e) => {
                              const next = [...prescriptions];
                              next[idx] = { ...rx, frequency: e.target.value };
                              setPrescriptions(next);
                            }}
                            className="min-h-[36px] rounded border border-[#D4DAD2] px-2 text-xs sm:col-span-2"
                          />
                          <input
                            type="text"
                            placeholder="Duration"
                            value={rx.duration}
                            onChange={(e) => {
                              const next = [...prescriptions];
                              next[idx] = { ...rx, duration: e.target.value };
                              setPrescriptions(next);
                            }}
                            className="min-h-[36px] rounded border border-[#D4DAD2] px-2 text-xs sm:col-span-2"
                          />
                          <div className="flex items-center gap-1 sm:col-span-2">
                            <input
                              type="text"
                              placeholder="Note"
                              value={rx.instructions}
                              onChange={(e) => {
                                const next = [...prescriptions];
                                next[idx] = { ...rx, instructions: e.target.value };
                                setPrescriptions(next);
                              }}
                              className="min-h-[36px] w-full rounded border border-[#D4DAD2] px-2 text-xs"
                            />
                            <button
                              type="button"
                              aria-label="Remove medicine"
                              onClick={() =>
                                setPrescriptions((prev) => prev.filter((item) => item.id !== rx.id))
                              }
                              className="p-1.5 text-[#8F281F] hover:bg-[#FCEEEC] rounded"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#55635D]">
                      No medications added yet. Use quick presets or click &ldquo;Add Medicine&rdquo;.
                    </p>
                  )}

                  {/* Optional Handwritten / Uploaded Prescription Photo */}
                  <div className="mt-3 border-t border-[#E2E6E1] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#111C18]">
                          Upload Prescription Photo (Optional)
                        </div>
                        <p className="text-[11px] text-[#55635D]">
                          Embedded in Prescription PDF, saved in Excel export, and shareable with patient
                        </p>
                      </div>
                      <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#0F6E5C] hover:border-[#0F6E5C]">
                        <Camera className="h-3.5 w-3.5" />
                        {rxPhotoDataUrl ? 'Replace Rx Photo' : 'Upload Rx Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleRxPhotoUpload}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {rxPhotoDataUrl && (
                      <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-[#D4DAD2] bg-white p-2">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={rxPhotoDataUrl}
                            alt="Prescription preview"
                            className="h-14 w-14 rounded border border-[#E2E6E1] object-cover"
                          />
                          <div className="text-xs">
                            <div className="font-semibold text-[#111C18]">
                              {rxPhotoName || 'prescription-photo.jpg'}
                            </div>
                            <div className="text-[11px] text-[#1B7A4B]">
                              Saved for Excel &amp; Patient WhatsApp/PDF
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setRxPhotoDataUrl(undefined);
                            setRxPhotoName(undefined);
                          }}
                          className="rounded px-2 py-1 text-xs font-semibold text-[#8F281F] hover:bg-[#FCEEEC]"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Billing & Follow-up */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111C18]">
                        Invoice &amp; Billing
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setBillItems((prev) => [
                            ...prev,
                            { id: `bi-${Date.now()}`, label: 'Lab / Procedure', amount: 250 },
                          ])
                        }
                        className="text-xs font-semibold text-[#0F6E5C] hover:underline"
                      >
                        + Add Charge
                      </button>
                    </div>
                    <div className="space-y-2">
                      {billItems.map((bi, idx) => (
                        <div key={bi.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={bi.label}
                            onChange={(e) => {
                              const next = [...billItems];
                              next[idx] = { ...bi, label: e.target.value };
                              setBillItems(next);
                            }}
                            className="min-h-[36px] flex-1 rounded border border-[#D4DAD2] bg-white px-2 text-xs"
                          />
                          <input
                            type="number"
                            min={0}
                            value={bi.amount}
                            onChange={(e) => {
                              const next = [...billItems];
                              next[idx] = { ...bi, amount: Number(e.target.value) || 0 };
                              setBillItems(next);
                            }}
                            className="min-h-[36px] w-24 rounded border border-[#D4DAD2] bg-white px-2 font-mono text-xs"
                          />
                          <button
                            type="button"
                            aria-label="Remove charge"
                            onClick={() =>
                              setBillItems((prev) => prev.filter((item) => item.id !== bi.id))
                            }
                            className="p-1 text-[#8F281F]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E2E6E1] pt-2.5">
                      <div>
                        <label className="block text-[11px] text-[#55635D]">Discount (INR)</label>
                        <input
                          type="number"
                          min={0}
                          value={discount}
                          onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                          className="mt-0.5 min-h-[36px] w-full rounded border border-[#D4DAD2] bg-white px-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#55635D]">Payment Status</label>
                        <select
                          value={paymentStatus}
                          onChange={(e) =>
                            setPaymentStatus(e.target.value as PatientRecord['paymentStatus'])
                          }
                          className="mt-0.5 min-h-[36px] w-full rounded border border-[#D4DAD2] bg-white px-2 text-xs"
                        >
                          <option value="Paid (UPI)">Paid (UPI)</option>
                          <option value="Paid (Cash)">Paid (Cash)</option>
                          <option value="Paid (Card)">Paid (Card)</option>
                          <option value="Pending">Pending</option>
                        </select>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-sm font-bold text-[#111C18]">
                      <span>Net Payable</span>
                      <span className="font-mono text-[#0F6E5C]">
                        {formatCurrencyINR(netBillAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Follow-up Plan */}
                  <div className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3.5">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#111C18]">
                      Next Follow-up Schedule
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-[#55635D]">Follow-up Date</label>
                        <input
                          type="date"
                          min={today}
                          value={followUpDate}
                          onChange={(e) => setFollowUpDate(e.target.value)}
                          className="mt-0.5 min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#55635D]">Follow-up Time</label>
                        <input
                          type="text"
                          value={followUpTime}
                          onChange={(e) => setFollowUpTime(e.target.value)}
                          placeholder="10:30 AM"
                          className="mt-0.5 min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2 text-xs"
                        />
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <label className="block text-[11px] text-[#55635D]">
                        Follow-up Instructions (shown on PDF)
                      </label>
                      <textarea
                        rows={3}
                        value={followUpInstructions}
                        onChange={(e) => setFollowUpInstructions(e.target.value)}
                        placeholder="e.g. Repeat fasting sugar & bring old Rx sheet"
                        className="mt-0.5 w-full rounded border border-[#D4DAD2] bg-white p-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E6E1] pt-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      className="min-h-[42px] rounded-lg border border-[#D4DAD2] bg-white px-4 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                    >
                      Save Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const rec = buildEditedRecord(false);
                        if (rec) {
                          const sms = buildBookingSMSText(rec, activeDoctor, state.settings, 0);
                          const entry = dispatchSMSMessage(rec.phone, sms, true);
                          onUpdateAppointment({
                            ...rec,
                            whatsappLog: [...rec.whatsappLog, entry],
                          });
                        }
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                    >
                      <MessageSquareText className="h-3.5 w-3.5" />
                      SMS Patient
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCompleteAndNotify(false)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#111C18] bg-white px-4 text-xs font-semibold text-[#111C18] hover:bg-[#F7F8F6]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Complete Only
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCompleteAndNotify(true)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#0F6E5C] px-4 text-xs font-semibold text-white hover:bg-[#0B5648]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Complete &amp; Send Rx to {editingPatient.phone}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E2E6E1] bg-white p-8 text-center text-sm text-[#55635D]">
                Select any patient from the queue to open their consultation workbench.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Multi-Day Inpatient Wards (Admit / ICU / Critical) */}
      {activeTab === 'wards' && (
        <section className="space-y-4 rounded-xl border border-[#E2E6E1] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6E1] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#111C18]">
                Inpatient &amp; Extended Stay Wards (Admit / ICU / Critical)
              </h2>
              <p className="text-xs text-[#55635D]">
                Patients staying more than one day with admission Date, Time, Day, and Ward/Bed assignment
              </p>
            </div>
            <span className="rounded-md bg-[#EBF3FD] px-3 py-1 font-mono text-xs font-semibold text-[#1D4E89]">
              {admittedPatients.length} Active Stay(s)
            </span>
          </div>

          {admittedPatients.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {admittedPatients.map((rec) => {
                const doc = activeDoctor;
                const info = rec.inpatientDetails;
                return (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-[#BDD5F5] bg-[#F8FBFF] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#1D4E89]">
                            {rec.tokenNumber}
                          </span>
                          <h3 className="text-sm font-semibold text-[#111C18]">
                            {rec.patientName}
                          </h3>
                          {info && <InpatientCategoryBadge category={info.category} />}
                        </div>
                        <p className="mt-0.5 text-xs text-[#55635D]">
                          {rec.age}y {rec.gender} · {rec.phone} · {doc.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdmitModalPatient(rec)}
                        className="rounded-md border border-[#BDD5F5] bg-white px-2.5 py-1 text-xs font-semibold text-[#1D4E89]"
                      >
                        Update Ward
                      </button>
                    </div>

                    {info && (
                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-[#E2E6E1] bg-white p-2.5 text-xs">
                        <div>
                          <div className="text-[10px] text-[#55635D]">Date</div>
                          <div className="font-mono font-semibold text-[#111C18]">
                            {info.admittedDate}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#55635D]">Time</div>
                          <div className="font-mono font-semibold text-[#111C18]">
                            {info.admittedTime}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#55635D]">Day</div>
                          <div className="font-semibold text-[#111C18]">{info.admittedDay}</div>
                        </div>
                        <div className="col-span-3 border-t border-[#E2E6E1] pt-1.5 text-[11px] text-[#55635D]">
                          <span className="font-semibold text-[#111C18]">Ward/Bed:</span>{' '}
                          {info.wardOrBed || 'Assigned at Desk'}
                          {info.stayNotes ? ` · ${info.stayNotes}` : ''}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPatientId(rec.id);
                          setActiveTab('desk');
                        }}
                        className="rounded-lg bg-[#111C18] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F6E5C]"
                      >
                        Open Rx &amp; Billing
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const completed: PatientRecord = {
                            ...rec,
                            status: 'completed',
                            completedAt: new Date().toISOString(),
                            invoiceNumber:
                              rec.invoiceNumber ||
                              `INV-${today.replace(/-/g, '')}-${rec.tokenNumber}`,
                          };
                          const text = buildPostVisitWhatsAppText(
                            completed,
                            doc,
                            state.settings
                          );
                          const entry = await dispatchWhatsAppMessage(
                            completed.phone,
                            text,
                            'post_visit_summary',
                            state.settings,
                            true
                          );
                          completed.whatsappLog = [...completed.whatsappLog, entry];
                          onUpdateAppointment(completed);
                          showToast(`Discharged ${rec.tokenNumber} & sent summary to ${rec.phone}.`);
                        }}
                        className="rounded-lg bg-[#0F6E5C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5648]"
                      >
                        Discharge &amp; Send Rx
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#D4DAD2] bg-[#F7F8F6] p-6 text-center text-xs text-[#55635D]">
              No patients currently admitted under Admit, ICU, or Critical care. Open any patient in the Queue or Consultation Workbench and click <span className="font-semibold text-[#1D4E89]">Admit / ICU / Critical</span> to move them here with Date, Time &amp; Day.
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Patient Records & Billing Ledger */}
      {activeTab === 'ledger' && (
        <section className="rounded-xl border border-[#E2E6E1] bg-white p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search patient name, token, diagnosis..."
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] pl-9 pr-3 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  'all',
                  'waiting',
                  'in_consultation',
                  'admitted',
                  'completed',
                  'late',
                  'review_later',
                  'cancelled',
                ] as const
              ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setLedgerFilter(st)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium capitalize ${
                      ledgerFilter === st
                        ? 'bg-[#0F6E5C] text-white'
                        : 'border border-[#E2E6E1] bg-[#F7F8F6] text-[#55635D]'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E6E1] text-[11px] font-semibold uppercase tracking-wider text-[#55635D]">
                  <th className="py-2.5 pr-3">Token</th>
                  <th className="py-2.5 pr-3">Patient</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Diagnosis</th>
                  <th className="py-2.5 pr-3">Bill Amount</th>
                  <th className="py-2.5 pr-3">Follow-up Details</th>
                  <th className="py-2.5 text-right">Actions &amp; PDFs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E1]">
                {filteredLedger.map((rec) => {
                  const doc = activeDoctor;
                  return (
                    <tr key={rec.id} className="hover:bg-[#F7F8F6]">
                      <td className="py-3 pr-3 font-mono font-bold text-[#0F6E5C]">
                        {rec.tokenNumber}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#111C18]">{rec.patientName}</div>
                        <div className="text-[11px] text-[#55635D]">
                          {rec.age}y {rec.gender} · {rec.phone}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <AppointmentStatusBadge status={rec.status} />
                          {rec.inpatientDetails && (
                            <InpatientCategoryBadge category={rec.inpatientDetails.category} />
                          )}
                        </div>
                        {rec.inpatientDetails && (
                          <div className="mt-0.5 text-[10px] text-[#1D4E89]">
                            {rec.inpatientDetails.admittedDate} · {rec.inpatientDetails.admittedDay}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 max-w-[220px] text-[#111C18]">
                        <div>
                          {rec.diagnosis || (
                            <span className="text-[#8A9790]">{rec.chiefComplaint}</span>
                          )}
                        </div>
                        {rec.prescriptionPhotoDataUrl && (
                          <span className="mt-0.5 inline-block rounded bg-[#E8F3F0] px-1.5 py-0.5 text-[10px] font-medium text-[#0F6E5C]">
                            Rx Photo Attached
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-mono font-semibold text-[#111C18]">
                          {formatCurrencyINR(rec.billAmount)}
                        </div>
                        <div className="text-[11px] text-[#55635D]">{rec.paymentStatus}</div>
                      </td>
                      <td className="py-3 pr-3">
                        {rec.followUpDate ? (
                          <div>
                            <div className="font-mono font-medium text-[#111C18]">
                              {rec.followUpDate} {rec.followUpTime || ''}
                            </div>
                            {rec.followUpInstructions && (
                              <div className="max-w-[180px] truncate text-[11px] text-[#55635D]">
                                {rec.followUpInstructions}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8A9790]">Not set</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPatientId(rec.id);
                              setActiveTab('desk');
                            }}
                            className="rounded border border-[#D4DAD2] bg-white px-2 py-1 font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            title="Download Invoice PDF"
                            onClick={() => downloadInvoicePDF(rec, doc, state.settings)}
                            className="rounded border border-[#D4DAD2] bg-white px-2 py-1 font-semibold text-[#0F6E5C] hover:bg-[#E8F3F0]"
                          >
                            Inv
                          </button>
                          <button
                            type="button"
                            title="Download Prescription PDF"
                            onClick={() => downloadPrescriptionPDF(rec, doc, state.settings)}
                            className="rounded border border-[#D4DAD2] bg-white px-2 py-1 font-semibold text-[#0F6E5C] hover:bg-[#E8F3F0]"
                          >
                            Rx
                          </button>
                          <button
                            type="button"
                            title="Download Follow-up PDF"
                            onClick={() => downloadFollowUpPDF(rec, doc, state.settings)}
                            className="rounded border border-[#D4DAD2] bg-white px-2 py-1 font-semibold text-[#0F6E5C] hover:bg-[#E8F3F0]"
                          >
                            F/U
                          </button>
                          <button
                            type="button"
                            title="Send Summary on WhatsApp"
                            onClick={async () => {
                              const text = buildPostVisitWhatsAppText(rec, doc, state.settings);
                              const entry = await dispatchWhatsAppMessage(
                                rec.phone,
                                text,
                                'post_visit_summary',
                                state.settings,
                                true
                              );
                              onUpdateAppointment({
                                ...rec,
                                whatsappLog: [...rec.whatsappLog, entry],
                              });
                            }}
                            className="rounded bg-[#1B7A4B] px-2 py-1 font-semibold text-white hover:bg-[#145C38]"
                          >
                            WA
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: Other Doctors (Number & Note ONLY) */}
      {activeTab === 'colleagues' && (
        <section className="space-y-4 rounded-xl border border-[#E2E6E1] bg-white p-4 sm:p-5">
          <div className="border-b border-[#E2E6E1] pb-3">
            <h2 className="text-base font-semibold text-[#111C18]">
              Other Doctors — Contact Number &amp; Note Only
            </h2>
            <p className="text-xs text-[#55635D]">
              Doctor privacy is strictly enforced. You can only view other doctors&apos; contact numbers and live notes—all patients, queues, fees, rooms, and credentials remain private.
            </p>
          </div>

          {otherDoctorsContactOnly.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {otherDoctorsContactOnly.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-4 space-y-2"
                >
                  <div className="text-sm font-semibold text-[#111C18]">{doc.name}</div>
                  <div className="flex items-center gap-2 text-xs text-[#111C18]">
                    <Phone className="h-3.5 w-3.5 text-[#0F6E5C]" />
                    <span className="font-mono font-semibold">{doc.whatsappNumber || 'Not listed'}</span>
                  </div>
                  <div className="rounded-lg border border-[#E2E6E1] bg-white p-2.5 text-xs text-[#55635D]">
                    <span className="font-semibold text-[#111C18]">Note: </span>
                    {doc.statusNote || 'No note set'}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#D4DAD2] bg-[#F7F8F6] p-6 text-center text-xs text-[#55635D]">
              No other doctors registered in this clinic yet.
            </div>
          )}
        </section>
      )}

      {/* TAB 5: 12 AM WhatsApp & Clinic Automation Settings */}
      {activeTab === 'automation' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="space-y-4 rounded-xl border border-[#E2E6E1] bg-white p-5 lg:col-span-7">
            <div>
              <h2 className="text-base font-semibold text-[#111C18]">
                Zero-Server 12:00 AM Rollover &amp; WhatsApp Configuration
              </h2>
              <p className="text-xs text-[#55635D]">
                All patient records remain locally on this workstation until after 12:00 AM, when the Excel report (.xlsx) and WhatsApp summary are dispatched to the Doctor.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                  Clinic Name
                </label>
                <input
                  type="text"
                  value={state.settings.clinicName}
                  onChange={(e) =>
                    onUpdateSettings({ ...state.settings, clinicName: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                  Doctor&apos;s EOD WhatsApp Number
                </label>
                <input
                  type="tel"
                  value={state.settings.doctorWhatsapp}
                  onChange={(e) =>
                    onUpdateSettings({ ...state.settings, doctorWhatsapp: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                  WhatsApp Dispatch Channel
                </label>
                <select
                  value={state.settings.whatsappMode}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...state.settings,
                      whatsappMode: e.target.value as ClinicSettings['whatsappMode'],
                    })
                  }
                  className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
                >
                  <option value="wa_link">Official WhatsApp Web / App Link (wa.me)</option>
                  <option value="cloud_webhook">Automated WhatsApp Cloud API / Webhook</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                  Clinic Slug (Isolated Portal)
                </label>
                <div className="flex min-h-[40px] items-center rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] px-3 font-mono text-xs text-[#55635D]">
                  /{state.settings.clinicSlug}
                </div>
              </div>
            </div>

            {state.settings.whatsappMode === 'cloud_webhook' && (
              <div className="grid gap-3 rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                    Webhook / Cloud API Endpoint URL
                  </label>
                  <input
                    type="url"
                    value={state.settings.webhookUrl}
                    onChange={(e) =>
                      onUpdateSettings({ ...state.settings, webhookUrl: e.target.value })
                    }
                    placeholder="https://graph.facebook.com/v20.0/..."
                    className="min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                    Bearer Token (Stored Locally)
                  </label>
                  <input
                    type="password"
                    value={state.settings.webhookToken}
                    onChange={(e) =>
                      onUpdateSettings({ ...state.settings, webhookToken: e.target.value })
                    }
                    placeholder="Optional API token"
                    className="min-h-[38px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2.5 font-medium text-[#111C18]">
                <input
                  type="checkbox"
                  checked={state.settings.autoMidnightDispatch}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...state.settings,
                      autoMidnightDispatch: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#0F6E5C]"
                />
                Automatically generate Excel (.xlsx) &amp; trigger Doctor WhatsApp report after 12:00 AM
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 font-medium text-[#111C18]">
                <input
                  type="checkbox"
                  checked={state.settings.clearQueueAfterMidnightExport}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...state.settings,
                      clearQueueAfterMidnightExport: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#0F6E5C]"
                />
                Reset daily transient queue after 12:00 AM Excel export succeeds (zero-server cleanup)
              </label>
            </div>

            {/* Hospital Registration & Unique ID for Owner Monitor Tool */}
            <div className="space-y-3 rounded-xl border border-[#A7D5C9] bg-[#E8F3F0]/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#0F6E5C]" />
                  <div>
                    <h3 className="text-xs font-semibold text-[#111C18]">
                      Hospital Portal Registration &amp; Unique Owner ID
                    </h3>
                    <p className="text-[11px] text-[#55635D]">
                      Generated on hospital registration. Enter this Unique ID in your separate Owner Monitor Tool to view doctors &amp; patients.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextId = generateUniqueHospitalId(state.settings.clinicName);
                    const updatedSettings: ClinicSettings = {
                      ...state.settings,
                      hospitalId: nextId,
                      hospitalRegisteredAt: new Date().toISOString(),
                    };
                    onUpdateSettings(updatedSettings);
                    showToast(`Generated new Unique Hospital ID: ${nextId}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#0F6E5C] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F6E5C] hover:bg-[#0F6E5C] hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  Register New Hospital ID
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#A7D5C9] bg-white px-3 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Dedicated Shareable Doctor Portal Link
                  </div>
                  <div className="font-mono text-xs font-semibold text-[#111C18]">
                    {buildClinicShareUrl(state.settings.clinicSlug)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const url = buildClinicShareUrl(state.settings.clinicSlug);
                    void navigator.clipboard?.writeText(url);
                    showToast(`Copied Doctor Link: ${url}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 py-1.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Link
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#A7D5C9] bg-white px-3 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Dedicated Patient Portal Link (Separate App — No Doctor Access)
                  </div>
                  <div className="font-mono text-xs font-semibold text-[#0F6E5C]">
                    {buildPatientPortalUrl(state.settings.clinicSlug)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const url = buildPatientPortalUrl(state.settings.clinicSlug);
                    void navigator.clipboard?.writeText(url);
                    showToast(`Copied Patient Link: ${url}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 py-1.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Patient Link
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#A7D5C9] bg-white px-3 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#55635D]">
                    Assigned Unique Hospital ID / Token (Private to Admin/Owner)
                  </div>
                  <div className="font-mono text-sm font-bold text-[#0F6E5C]">
                    {state.settings.hospitalId}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(state.settings.hospitalId);
                      showToast(`Copied Hospital ID ${state.settings.hospitalId}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D4DAD2] bg-[#F7F8F6] px-2.5 py-1.5 text-xs font-semibold text-[#111C18] hover:border-[#0F6E5C]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy ID
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await syncHospitalSnapshotToOwnerTool(state);
                      showToast(
                        ok
                          ? `Synced ${state.settings.hospitalId} live to Owner Monitor Tool!`
                          : 'Owner Monitor Tool server not reachable at ' +
                              state.settings.ownerToolSyncUrl
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-[#0F6E5C] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5648]"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Sync Now
                  </button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#111C18]">
                    Owner Monitor Tool Sync URL
                  </label>
                  <input
                    type="url"
                    value={state.settings.ownerToolSyncUrl}
                    onChange={(e) =>
                      onUpdateSettings({ ...state.settings, ownerToolSyncUrl: e.target.value })
                    }
                    className="min-h-[36px] w-full rounded border border-[#D4DAD2] bg-white px-2.5 font-mono text-[11px]"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 self-end rounded border border-[#D4DAD2] bg-white px-3 py-2 text-[11px] font-medium text-[#111C18]">
                  <input
                    type="checkbox"
                    checked={state.settings.autoSyncToOwnerTool}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...state.settings,
                        autoSyncToOwnerTool: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#0F6E5C]"
                  />
                  Auto-sync live data to Owner Tool
                </label>
              </div>
            </div>

            <div className="rounded-lg border border-[#F2D3B8] bg-[#FDF3EB] p-3 text-xs text-[#9A4F1B]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <span className="font-semibold">How Midnight Auto-Dispatch Works Without a Server:</span>{' '}
                  Keep this Clinic Desk tab open on the reception workstation. At 12:00 AM (00:00), the app automatically builds the daily <span className="font-mono">.xlsx</span> Excel workbook, triggers your WhatsApp report to {state.settings.doctorWhatsapp}, and logs the settlement below.
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-[#E2E6E1] bg-white p-5 lg:col-span-5">
            <h3 className="text-sm font-semibold text-[#111C18]">
              12:00 AM My WhatsApp Message Preview &amp; History
            </h3>
            <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3 font-mono text-[11px] text-[#111C18]">
              {buildDoctorEodSummaryText(myAppointments, state.settings, today)}
            </pre>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#55635D]">
                Dispatch History ({state.eodDispatchHistory.length})
              </h4>
              {state.eodDispatchHistory.length > 0 ? (
                <ul className="space-y-2">
                  {state.eodDispatchHistory.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-[#111C18]">
                        <span>{item.excelFileName}</span>
                        <span className="font-mono text-[#0F6E5C]">
                          {formatCurrencyINR(item.totalRevenue)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#55635D]">
                        {item.patientCount} patients · {new Date(item.dispatchedAt).toLocaleString()} ·{' '}
                        {item.channel}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#55635D]">
                  No midnight dispatches logged yet today. Click &ldquo;Send EOD Excel + WhatsApp Now&rdquo; above to test immediately.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {showAddDoctorModal && (
        <AddDoctorModal
          existingCount={state.doctors.length}
          existingLoginIds={state.doctors.map((d) => d.loginId)}
          onClose={() => setShowAddDoctorModal(false)}
          onCreateDoctor={(doc) => {
            onAddDoctor(doc);
            showToast(`Added ${doc.name} (Login ID: ${doc.loginId}). They can now sign in separately.`);
          }}
        />
      )}

      {showOfflinePatientModal && (
        <AddOfflinePatientModal
          doctor={activeDoctor}
          onClose={() => setShowOfflinePatientModal(false)}
          onCreateOfflinePatient={handleCreateOfflineWalkin}
        />
      )}

      {admitModalPatient && (
        <AdmitInpatientModal
          patient={admitModalPatient}
          onClose={() => setAdmitModalPatient(null)}
          onConfirmAdmit={(details) => handleConfirmAdmit(admitModalPatient, details)}
        />
      )}
    </div>
  );
};
