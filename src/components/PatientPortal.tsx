import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BedDouble,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquareText,
  PauseCircle,
  Pill,
  Receipt,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { ClinicSettings, DoctorProfile, PatientRecord } from '../types/clinic';
import {
  findActiveBookingForPhone,
  formatCurrencyINR,
  generateNextToken,
  getDoctorQueueTelemetry,
  getPatientWaitEstimate,
  normalizePhoneDigits,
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
  buildPostVisitWhatsAppText,
  dispatchSMSMessage,
  dispatchWhatsAppMessage,
} from '../utils/whatsappAndExcel';
import {
  AppointmentStatusBadge,
  DoctorStatusBadge,
  InpatientCategoryBadge,
} from './StatusBadges';

interface PatientPortalProps {
  doctors: DoctorProfile[];
  appointments: PatientRecord[];
  settings: ClinicSettings;
  onBookAppointment: (newRecord: PatientRecord) => void;
  onUpdateFollowUp: (
    appointmentId: string,
    followUpDate: string,
    followUpTime: string,
    followUpInstructions: string
  ) => void;
  onAppendWhatsAppLog: (appointmentId: string, entry: PatientRecord['whatsappLog'][number]) => void;
}

const TIME_SLOTS = [
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '04:30 PM',
  '05:00 PM',
  '05:30 PM',
  '06:00 PM',
];

export const PatientPortal: React.FC<PatientPortalProps> = ({
  doctors,
  appointments,
  settings,
  onBookAppointment,
  onUpdateFollowUp,
  onAppendWhatsAppLog,
}) => {
  const today = getTodayISO();
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(doctors[0]?.id || '');
  const [activePanel, setActivePanel] = useState<'book' | 'lookup'>('book');
  const [trackedAppointmentId, setTrackedAppointmentId] = useState<string>('');
  const [unlockedIds, setUnlockedIds] = useState<string[]>([]);
  const [verifyPhoneInput, setVerifyPhoneInput] = useState<string>('');
  const [verifyError, setVerifyError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [bookingError, setBookingError] = useState<string>('');

  // Booking Form State
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [age, setAge] = useState('32');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [visitType, setVisitType] = useState<PatientRecord['visitType']>('New Consultation');
  const [appointmentDate, setAppointmentDate] = useState(today);
  const [appointmentSlot, setAppointmentSlot] = useState('10:30 AM');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [patientNote, setPatientNote] = useState('');
  const [wantsPreFollowUp, setWantsPreFollowUp] = useState(false);
  const [preferredFollowUpDate, setPreferredFollowUpDate] = useState('');
  const [preferredFollowUpTime, setPreferredFollowUpTime] = useState('10:30 AM');
  const [bookingBanner, setBookingBanner] = useState<{
    token: string;
    waText: string;
    smsText: string;
    approxWaitMins: number;
    recordId: string;
  } | null>(null);

  // Follow-up editor on tracked visit
  const [editFollowUpDate, setEditFollowUpDate] = useState('');
  const [editFollowUpTime, setEditFollowUpTime] = useState('10:30 AM');
  const [editFollowUpNote, setEditFollowUpNote] = useState('');
  const [followUpSavedNotice, setFollowUpSavedNotice] = useState(false);

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.id === selectedDoctorId) || doctors[0],
    [doctors, selectedDoctorId]
  );

  const queueTelemetry = useMemo(
    () => getDoctorQueueTelemetry(appointments, selectedDoctor, today),
    [appointments, selectedDoctor, today]
  );

  const trackedRecord = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const matched = appointments.find(
        (a) =>
          a.tokenNumber.toLowerCase() === q ||
          a.patientName.toLowerCase().includes(q) ||
          a.phone.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
      );
      if (matched) return matched;
    }
    return appointments.find((a) => a.id === trackedAppointmentId) || appointments[0] || null;
  }, [appointments, searchQuery, trackedAppointmentId]);

  const trackedDoctor = useMemo(() => {
    if (!trackedRecord) return selectedDoctor;
    return doctors.find((d) => d.id === trackedRecord.doctorId) || selectedDoctor;
  }, [doctors, trackedRecord, selectedDoctor]);

  const trackedWaitInfo = useMemo(() => {
    if (!trackedRecord || !trackedDoctor) return null;
    return getPatientWaitEstimate(appointments, trackedRecord, trackedDoctor);
  }, [appointments, trackedRecord, trackedDoctor]);

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim() || !phone.trim() || !selectedDoctor) return;

    const existingActive = findActiveBookingForPhone(appointments, phone, appointmentDate);
    if (existingActive) {
      const existingDoc = doctors.find((d) => d.id === existingActive.doctorId);
      setBookingError(
        `This contact number already has an active appointment (Token ${existingActive.tokenNumber} with ${
          existingDoc?.name || 'another doctor'
        }). One patient cannot register for multiple doctors simultaneously.`
      );
      return;
    }
    setBookingError('');

    const { tokenNumber, tokenOrder } = generateNextToken(
      appointments,
      selectedDoctor,
      appointmentDate
    );

    const newRecord: PatientRecord = {
      id: `apt-${Date.now()}`,
      tokenNumber,
      tokenOrder,
      patientName: patientName.trim(),
      phone: phone.trim(),
      age: Math.max(1, Number(age) || 30),
      gender,
      doctorId: selectedDoctor.id,
      visitType,
      appointmentDate,
      appointmentSlot,
      chiefComplaint: chiefComplaint.trim() || 'General OPD consultation',
      patientNote: patientNote.trim() || undefined,
      registrationSource: 'online',
      status: 'waiting',
      bookedAt: new Date().toISOString(),
      prescriptions: [],
      billItems: [{ id: `bi-${Date.now()}`, label: 'OPD Consultation Fee', amount: selectedDoctor.baseFee }],
      discount: 0,
      billAmount: selectedDoctor.baseFee,
      paymentStatus: 'Pending',
      followUpDate: wantsPreFollowUp && preferredFollowUpDate ? preferredFollowUpDate : undefined,
      followUpTime: wantsPreFollowUp && preferredFollowUpDate ? preferredFollowUpTime : undefined,
      whatsappLog: [],
    };

    const waitEstimate = getPatientWaitEstimate(
      [...appointments, newRecord],
      newRecord,
      selectedDoctor
    );
    const waText = buildBookingWhatsAppText(
      newRecord,
      selectedDoctor,
      settings,
      waitEstimate.approxWaitMins
    );
    const smsText = buildBookingSMSText(
      newRecord,
      selectedDoctor,
      settings,
      waitEstimate.approxWaitMins
    );

    const logEntry = await dispatchWhatsAppMessage(
      newRecord.phone,
      waText,
      'booking_confirmation',
      settings,
      false
    );

    newRecord.whatsappLog = [
      logEntry,
      {
        id: `sms-auto-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'sms_booking',
        recipient: newRecord.phone,
        preview: smsText.slice(0, 140),
        deliveryMode: 'auto_queued',
      },
    ];
    newRecord.whatsappNotifiedAt = new Date().toISOString();

    onBookAppointment(newRecord);
    downloadAppointmentTicketPDF(newRecord, selectedDoctor, settings, waitEstimate.approxWaitMins);
    setTrackedAppointmentId(newRecord.id);
    setUnlockedIds((prev) => (prev.includes(newRecord.id) ? prev : [...prev, newRecord.id]));
    setBookingBanner({
      token: tokenNumber,
      waText,
      smsText,
      approxWaitMins: waitEstimate.approxWaitMins,
      recordId: newRecord.id,
    });
    setPatientName('');
    setPhone('+91');
    setChiefComplaint('');
    setPatientNote('');
    setWantsPreFollowUp(false);
    setPreferredFollowUpDate('');
  };

  const handleSaveFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedRecord || !editFollowUpDate) return;
    onUpdateFollowUp(trackedRecord.id, editFollowUpDate, editFollowUpTime, editFollowUpNote);
    setFollowUpSavedNotice(true);
    setTimeout(() => setFollowUpSavedNotice(false), 3000);
  };

  const selectTrackedRecord = (rec: PatientRecord) => {
    setTrackedAppointmentId(rec.id);
    setSearchQuery('');
    setVerifyPhoneInput('');
    setVerifyError('');
    setEditFollowUpDate(rec.followUpDate || '');
    setEditFollowUpTime(rec.followUpTime || '10:30 AM');
    setEditFollowUpNote(rec.followUpInstructions || '');
    setActivePanel('lookup');
  };

  const isRecordUnlocked = (rec: PatientRecord | null): boolean => {
    if (!rec) return false;
    return unlockedIds.includes(rec.id);
  };

  const handleVerifyPhoneUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedRecord) return;
    const entered = verifyPhoneInput.replace(/[^\d]/g, '');
    const actualFull = normalizePhoneDigits(trackedRecord.phone);
    const actualLast4 = actualFull.slice(-4);
    if (
      entered.length >= 4 &&
      (entered === actualLast4 || entered.slice(-10) === actualFull)
    ) {
      setUnlockedIds((prev) =>
        prev.includes(trackedRecord.id) ? prev : [...prev, trackedRecord.id]
      );
      setVerifyError('');
    } else {
      setVerifyError('Phone number did not match this appointment. Enter the registered phone or last 4 digits.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Doctor Availability & Queue Telemetry Strip */}
      <section aria-label="Live Doctor Availability and Queue Telemetry">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-[#111C18] sm:text-2xl">
              Live OPD Queue &amp; Patient Desk
            </h1>
            <p className="text-sm text-[#55635D]">
              Real-time token status, wait estimates, instant booking, and post-visit PDFs — synced directly without a server.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E6E1] bg-white px-3 py-1.5 text-xs font-medium text-[#55635D]">
            <span className="h-2 w-2 rounded-full bg-[#1B7A4B]" />
            Live Clinic Telemetry · {today}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {doctors.map((doc) => {
            const tel = getDoctorQueueTelemetry(appointments, doc, today);
            const isSelected = doc.id === selectedDoctor?.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDoctorId(doc.id)}
                className={`group text-left rounded-xl border p-4 transition-colors ${
                  isSelected
                    ? 'border-[#0F6E5C] bg-white ring-1 ring-[#0F6E5C]/25'
                    : 'border-[#E2E6E1] bg-white hover:border-[#B9C4BC]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-[#111C18]">{doc.name}</h2>
                      {isSelected && (
                        <span className="rounded bg-[#E8F3F0] px-1.5 py-0.5 text-[11px] font-semibold text-[#0F6E5C]">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#55635D]">
                      {doc.specialty} · <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{doc.room}</span>
                    </p>
                  </div>
                  <DoctorStatusBadge status={doc.status} />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3">
                  <div>
                    <div className="text-[11px] font-medium text-[#55635D]">Current Token</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-[#0F6E5C] tabular-nums">
                      {tel.currentToken}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#55635D]">Waiting Ahead</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-[#111C18] tabular-nums">
                      {tel.waitingCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#55635D]">Approx Wait</div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-[#111C18] tabular-nums">
                      {doc.status === 'off_duty' ? 'Closed' : `~${tel.nextAvailableWaitMins}m`}
                    </div>
                  </div>
                </div>

                {doc.statusNote && (
                  <p className="mt-2.5 text-xs text-[#55635D]">
                    <span className="font-medium text-[#111C18]">Status note:</span> {doc.statusNote}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Two-Column Asymmetric Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Booking & My Visit / PDFs */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-[#E2E6E1] bg-white">
            {/* Switcher Tabs */}
            <div className="flex border-b border-[#E2E6E1] p-1.5">
              <button
                type="button"
                onClick={() => setActivePanel('book')}
                className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors ${
                  activePanel === 'book'
                    ? 'bg-[#0F6E5C] text-white'
                    : 'text-[#55635D] hover:bg-[#F1F3EF] hover:text-[#111C18]'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                Book Appointment
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('lookup')}
                className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors ${
                  activePanel === 'lookup'
                    ? 'bg-[#0F6E5C] text-white'
                    : 'text-[#55635D] hover:bg-[#F1F3EF] hover:text-[#111C18]'
                }`}
              >
                <FileText className="h-4 w-4" />
                My Visit, Follow-up &amp; PDFs
              </button>
            </div>

            {activePanel === 'book' ? (
              <div className="p-5 sm:p-6">
                {bookingBanner && (
                  <div className="mb-5 rounded-xl border border-[#BFE3CE] bg-[#EAF6EF] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1B7A4B]" />
                        <div>
                          <div className="text-sm font-semibold text-[#145C38]">
                            Appointment Booked — Token{' '}
                            <span className="font-mono">{bookingBanner.token}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#145C38]/90">
                            Appointment Pass PDF downloaded automatically. Dispatch your booking confirmation directly via WhatsApp or SMS below.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const rec = appointments.find((a) => a.id === bookingBanner.recordId);
                            if (rec) {
                              const entry = await dispatchWhatsAppMessage(
                                rec.phone,
                                bookingBanner.waText,
                                'booking_confirmation',
                                settings,
                                true
                              );
                              onAppendWhatsAppLog(rec.id, entry);
                            }
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B7A4B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#145C38]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Send on WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const rec = appointments.find((a) => a.id === bookingBanner.recordId);
                            if (rec) {
                              const entry = dispatchSMSMessage(rec.phone, bookingBanner.smsText, true);
                              onAppendWhatsAppLog(rec.id, entry);
                            }
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1B7A4B] bg-white px-3 py-1.5 text-xs font-semibold text-[#145C38] hover:bg-[#F7F8F6]"
                        >
                          <MessageSquareText className="h-3.5 w-3.5" />
                          Send SMS
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const rec = appointments.find((a) => a.id === bookingBanner.recordId);
                            if (rec) {
                              downloadAppointmentTicketPDF(
                                rec,
                                selectedDoctor,
                                settings,
                                bookingBanner.approxWaitMins
                              );
                            }
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1B7A4B]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#145C38] hover:bg-[#F7F8F6]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Booking PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setActivePanel('lookup')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1B7A4B]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#145C38] hover:bg-[#F7F8F6]"
                        >
                          Open My Ticket
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <form onSubmit={handleBookSubmit} className="space-y-4">
                  {bookingError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-[#F2C7C2] bg-[#FCEEEC] p-3.5 text-xs text-[#8F281F]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>{bookingError}</div>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-b border-[#E2E6E1] pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#111C18]">
                        Schedule OPD Visit with {selectedDoctor.name}
                      </h3>
                      <p className="text-xs text-[#55635D]">
                        Consultation Fee: {formatCurrencyINR(selectedDoctor.baseFee)} · Avg {selectedDoctor.avgConsultMins} mins/patient
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Patient Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={patientName}
                        onChange={(e) => setPatientName(e.target.value)}
                        placeholder="e.g. Priya Sharma"
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] placeholder:text-[#8A9790] focus:border-[#0F6E5C]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        WhatsApp Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+9198XXXXXXXX"
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 font-mono text-sm text-[#111C18] placeholder:text-[#8A9790] focus:border-[#0F6E5C]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Age *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={115}
                        required
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Gender
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as 'Female' | 'Male' | 'Other')}
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                      >
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Visit Type
                      </label>
                      <select
                        value={visitType}
                        onChange={(e) => setVisitType(e.target.value as PatientRecord['visitType'])}
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                      >
                        <option value="New Consultation">New Consultation</option>
                        <option value="Follow-up Visit">Follow-up Visit</option>
                        <option value="Urgent Review">Urgent Review</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Appointment Date
                      </label>
                      <input
                        type="date"
                        value={appointmentDate}
                        min={today}
                        onChange={(e) => setAppointmentDate(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                        Preferred Time Slot
                      </label>
                      <select
                        value={appointmentSlot}
                        onChange={(e) => setAppointmentSlot(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                      >
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                      Symptoms / Reason for Visit
                    </label>
                    <input
                      type="text"
                      value={chiefComplaint}
                      onChange={(e) => setChiefComplaint(e.target.value)}
                      placeholder="e.g. Fever since 2 days, blood pressure check, lab review"
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] placeholder:text-[#8A9790] focus:border-[#0F6E5C]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                      Patient Note for Doctor (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={patientNote}
                      onChange={(e) => setPatientNote(e.target.value)}
                      placeholder="Allergies, ongoing medicines, wheelchair assistance, or any note for the doctor..."
                      className="w-full rounded-lg border border-[#D4DAD2] bg-white p-3 text-sm text-[#111C18] placeholder:text-[#8A9790] focus:border-[#0F6E5C]"
                    />
                  </div>

                  {/* Optional Self-Service Follow-up Scheduling */}
                  <div className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3.5">
                    <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#111C18]">
                      <input
                        type="checkbox"
                        checked={wantsPreFollowUp}
                        onChange={(e) => setWantsPreFollowUp(e.target.checked)}
                        className="h-4 w-4 rounded border-[#D4DAD2] accent-[#0F6E5C]"
                      />
                      Also set a preferred follow-up date &amp; time in advance
                    </label>

                    {wantsPreFollowUp && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-[#55635D]">
                            Follow-up Date
                          </label>
                          <input
                            type="date"
                            min={today}
                            value={preferredFollowUpDate}
                            onChange={(e) => setPreferredFollowUpDate(e.target.value)}
                            className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-[#55635D]">
                            Follow-up Time
                          </label>
                          <select
                            value={preferredFollowUpTime}
                            onChange={(e) => setPreferredFollowUpTime(e.target.value)}
                            className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm"
                          >
                            {TIME_SLOTS.map((slot) => (
                              <option key={slot} value={slot}>
                                {slot}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-[#55635D]">
                      Est. Wait if booked now:{' '}
                      <span className="font-mono font-semibold text-[#111C18]">
                        ~{queueTelemetry.nextAvailableWaitMins} mins
                      </span>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6E5C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B5648]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm Booking &amp; Generate Token
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* My Visit, Follow-up & PDFs Panel */
              <div className="space-y-5 p-5 sm:p-6">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                    Find Appointment by Token, Patient Name, or Phone
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Try A-01, Meera, Kavita, Rohan, or phone..."
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
                    />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {appointments.slice(0, 6).map((a) => {
                      const doc = doctors.find((d) => d.id === a.doctorId);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => selectTrackedRecord(a)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            trackedRecord?.id === a.id
                              ? 'border-[#0F6E5C] bg-[#E8F3F0] text-[#0F6E5C]'
                              : 'border-[#E2E6E1] bg-[#F7F8F6] text-[#55635D] hover:text-[#111C18]'
                          }`}
                        >
                          <span className="font-mono font-semibold">{a.tokenNumber}</span> ·{' '}
                          {a.patientName.split(' ')[0]} ·{' '}
                          <span className="text-[11px] opacity-80">
                            {doc?.name.replace('Dr. ', '') || 'Doctor'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {trackedRecord && trackedDoctor && trackedWaitInfo ? (
                  <div className="space-y-4 rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E6E1] pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#111C18] px-2 py-0.5 font-mono text-sm font-bold text-white">
                            {trackedRecord.tokenNumber}
                          </span>
                          <h3 className="text-base font-semibold text-[#111C18]">
                            {trackedRecord.patientName}
                          </h3>
                          <AppointmentStatusBadge status={trackedRecord.status} />
                        </div>
                        <p className="mt-1 text-xs text-[#55635D]">
                          Consulting Doctor: <span className="font-medium text-[#111C18]">{trackedDoctor.name}</span> · {trackedRecord.appointmentDate} at{' '}
                          {trackedRecord.appointmentSlot}
                        </p>
                      </div>
                      {isRecordUnlocked(trackedRecord) && (
                        <button
                          type="button"
                          onClick={async () => {
                            const text =
                              trackedRecord.status === 'completed'
                                ? buildPostVisitWhatsAppText(trackedRecord, trackedDoctor, settings)
                                : buildBookingWhatsAppText(
                                    trackedRecord,
                                    trackedDoctor,
                                    settings,
                                    trackedWaitInfo.approxWaitMins
                                  );
                            const entry = await dispatchWhatsAppMessage(
                              trackedRecord.phone,
                              text,
                              trackedRecord.status === 'completed'
                                ? 'post_visit_summary'
                                : 'booking_confirmation',
                              settings,
                              true
                            );
                            onAppendWhatsAppLog(trackedRecord.id, entry);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B7A4B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#145C38]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp Update
                        </button>
                      )}
                    </div>

                    {/* Public Lobby Queue Telemetry (visible for any looked-up token) */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-lg border border-[#E2E6E1] bg-white p-3">
                        <div className="text-[11px] font-medium text-[#55635D]">Doctor Now On</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-[#0F6E5C]">
                          {getDoctorQueueTelemetry(appointments, trackedDoctor, today).currentToken}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E2E6E1] bg-white p-3">
                        <div className="text-[11px] font-medium text-[#55635D]">Approx Wait</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-[#111C18]">
                          {trackedRecord.status === 'waiting'
                            ? `~${trackedWaitInfo.approxWaitMins} mins`
                            : trackedWaitInfo.estimatedCallTime}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E2E6E1] bg-white p-3">
                        <div className="text-[11px] font-medium text-[#55635D]">Consulting Room</div>
                        <div className="mt-0.5 text-xs font-semibold text-[#111C18]">
                          {trackedDoctor.room}
                        </div>
                      </div>
                    </div>

                    {!isRecordUnlocked(trackedRecord) ? (
                      <form
                        onSubmit={handleVerifyPhoneUnlock}
                        className="rounded-lg border border-[#D4DAD2] bg-white p-4 space-y-2.5"
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#111C18]">
                          <Lock className="h-4 w-4 text-[#0F6E5C]" />
                          Private Medical &amp; Billing Details Protected
                        </div>
                        <p className="text-xs text-[#55635D]">
                          Lobby board shows Token, Name, and Consulting Doctor only. Verify this patient&apos;s registered phone number (or last 4 digits) to access Prescription PDF, Invoice PDF, Bill Amount, and Follow-up controls.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="tel"
                            required
                            value={verifyPhoneInput}
                            onChange={(e) => {
                              setVerifyPhoneInput(e.target.value);
                              setVerifyError('');
                            }}
                            placeholder="Registered phone or last 4 digits"
                            className="min-h-[40px] flex-1 rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
                          />
                          <button
                            type="submit"
                            className="min-h-[40px] rounded-lg bg-[#0F6E5C] px-4 text-xs font-semibold text-white hover:bg-[#0B5648]"
                          >
                            Verify &amp; Unlock
                          </button>
                        </div>
                        {verifyError && (
                          <p className="text-xs font-medium text-[#8F281F]">{verifyError}</p>
                        )}
                      </form>
                    ) : (
                      <>
                        <div className="flex items-center justify-between rounded-lg border border-[#E2E6E1] bg-white px-3 py-2 text-xs">
                          <span className="text-[#55635D]">
                            Verified Phone: <span className="font-mono font-semibold text-[#111C18]">{trackedRecord.phone}</span>
                          </span>
                          <span className="font-mono font-bold text-[#0F6E5C]">
                            Bill: {formatCurrencyINR(trackedRecord.billAmount)} ({trackedRecord.paymentStatus})
                          </span>
                        </div>

                    {/* Late / Hold Banner */}
                    {(trackedRecord.status === 'late' || trackedRecord.status === 'review_later') && (
                      <div className="flex items-start gap-2.5 rounded-lg border border-[#F2D3B8] bg-[#FDF3EB] p-3 text-xs text-[#9A4F1B]">
                        <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <span className="font-semibold">Slot Held (Late / Review Later):</span>{' '}
                          You were not present when called. Please check in at the clinic desk when you arrive so the doctor can resume your consultation without holding other patients.
                        </div>
                      </div>
                    )}

                    {/* Admitted / ICU / Critical Ward Banner */}
                    {trackedRecord.status === 'admitted' && trackedRecord.inpatientDetails && (
                      <div className="flex items-start gap-2.5 rounded-lg border border-[#BDD5F5] bg-[#EBF3FD] p-3 text-xs text-[#1D4E89]">
                        <BedDouble className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 font-semibold">
                            <span>Extended Inpatient Care</span>
                            <InpatientCategoryBadge
                              category={trackedRecord.inpatientDetails.category}
                            />
                          </div>
                          <div>
                            Admitted on{' '}
                            <span className="font-mono font-semibold">
                              {trackedRecord.inpatientDetails.admittedDate}
                            </span>{' '}
                            ({trackedRecord.inpatientDetails.admittedDay}) at{' '}
                            <span className="font-mono font-semibold">
                              {trackedRecord.inpatientDetails.admittedTime}
                            </span>
                            {trackedRecord.inpatientDetails.wardOrBed
                              ? ` · ${trackedRecord.inpatientDetails.wardOrBed}`
                              : ''}
                          </div>
                        </div>
                      </div>
                    )}

                    {trackedRecord.patientNote && (
                      <div className="rounded-lg border border-[#E2E6E1] bg-white px-3 py-2 text-xs text-[#55635D]">
                        <span className="font-semibold text-[#111C18]">Patient Note:</span>{' '}
                        {trackedRecord.patientNote}
                      </div>
                    )}

                    {/* Post-Consultation & Booking PDFs */}
                    <div className="rounded-lg border border-[#E2E6E1] bg-white p-3.5">
                      <div className="mb-2.5 flex items-center justify-between">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#55635D]">
                          Consultation &amp; Booking Documents (PDF)
                        </h4>
                        {trackedRecord.status !== 'completed' && (
                          <span className="text-[11px] text-[#C86D2D]">
                            Full Rx &amp; Invoice finalize after consultation
                          </span>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        <button
                          type="button"
                          onClick={() =>
                            downloadAppointmentTicketPDF(
                              trackedRecord,
                              trackedDoctor,
                              settings,
                              trackedWaitInfo.approxWaitMins
                            )
                          }
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-3 text-xs font-semibold text-[#111C18] transition-colors hover:border-[#0F6E5C] hover:bg-[#E8F3F0] hover:text-[#0F6E5C]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Booking PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoicePDF(trackedRecord, trackedDoctor, settings)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-3 text-xs font-semibold text-[#111C18] transition-colors hover:border-[#0F6E5C] hover:bg-[#E8F3F0] hover:text-[#0F6E5C]"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Invoice PDF
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadPrescriptionPDF(trackedRecord, trackedDoctor, settings)
                          }
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-3 text-xs font-semibold text-[#111C18] transition-colors hover:border-[#0F6E5C] hover:bg-[#E8F3F0] hover:text-[#0F6E5C]"
                        >
                          <Pill className="h-3.5 w-3.5" />
                          Prescription PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadFollowUpPDF(trackedRecord, trackedDoctor, settings)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] px-3 text-xs font-semibold text-[#111C18] transition-colors hover:border-[#0F6E5C] hover:bg-[#E8F3F0] hover:text-[#0F6E5C]"
                        >
                          <Calendar className="h-3.5 w-3.5" />
                          Follow-up PDF
                        </button>
                      </div>

                      {trackedRecord.prescriptionPhotoDataUrl && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-2.5">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={trackedRecord.prescriptionPhotoDataUrl}
                              alt="Uploaded prescription"
                              className="h-12 w-12 rounded border border-[#D4DAD2] object-cover"
                            />
                            <div className="text-xs">
                              <div className="font-semibold text-[#111C18]">
                                Uploaded Rx Photo Attached
                              </div>
                              <div className="text-[11px] text-[#55635D]">
                                {trackedRecord.prescriptionPhotoName || 'prescription.jpg'}
                              </div>
                            </div>
                          </div>
                          <a
                            href={trackedRecord.prescriptionPhotoDataUrl}
                            download={
                              trackedRecord.prescriptionPhotoName ||
                              `Rx_${trackedRecord.tokenNumber}.jpg`
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#D4DAD2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F6E5C] hover:border-[#0F6E5C]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download Photo
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Patient Self-Service Follow-Up Date & Time */}
                    <form
                      onSubmit={handleSaveFollowUp}
                      className="rounded-lg border border-[#E2E6E1] bg-white p-3.5"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-[#111C18]">
                          Set or Reschedule Follow-up Date &amp; Time
                        </h4>
                        {trackedRecord.followUpDate && (
                          <span className="font-mono text-[11px] font-medium text-[#0F6E5C]">
                            Current: {trackedRecord.followUpDate}{' '}
                            {trackedRecord.followUpTime || ''}
                          </span>
                        )}
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-3">
                        <input
                          type="date"
                          min={today}
                          required
                          value={editFollowUpDate}
                          onChange={(e) => setEditFollowUpDate(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-[#D4DAD2] px-2.5 text-xs"
                        />
                        <select
                          value={editFollowUpTime}
                          onChange={(e) => setEditFollowUpTime(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-[#D4DAD2] px-2.5 text-xs"
                        >
                          {TIME_SLOTS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          className="min-h-[40px] rounded-lg bg-[#111C18] px-3 text-xs font-semibold text-white hover:bg-[#0F6E5C]"
                        >
                          Save Follow-up
                        </button>
                      </div>
                      <input
                        type="text"
                        value={editFollowUpNote}
                        onChange={(e) => setEditFollowUpNote(e.target.value)}
                        placeholder="Optional note for doctor (e.g. Bringing fasting lipid report)"
                        className="mt-2 min-h-[38px] w-full rounded-lg border border-[#D4DAD2] px-2.5 text-xs"
                      />
                      {followUpSavedNotice && (
                        <p className="mt-2 text-xs font-medium text-[#1B7A4B]">
                          Follow-up slot saved &amp; synced to Doctor Dashboard.
                        </p>
                      )}
                    </form>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-[#55635D]">No matching appointment found.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Live Queue Stream */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-[#E2E6E1] bg-white p-5">
            <div className="flex items-center justify-between border-b border-[#E2E6E1] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#111C18]">
                  Live Queue — {selectedDoctor.name.split(' ').slice(0, 2).join(' ')}
                </h3>
                <p className="text-xs text-[#55635D]">
                  Average {selectedDoctor.avgConsultMins} mins per patient
                </p>
              </div>
              <span className="rounded-md bg-[#F1F3EF] px-2.5 py-1 font-mono text-xs font-semibold text-[#111C18]">
                {queueTelemetry.todayList.length} Today
              </span>
            </div>

            {/* Now In Consultation */}
            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F6E5C]">
                Now Consulting
              </div>
              {queueTelemetry.inConsultation ? (
                <button
                  type="button"
                  onClick={() => selectTrackedRecord(queueTelemetry.inConsultation!)}
                  className="flex w-full items-center justify-between rounded-xl border border-[#A7D5C9] bg-[#E8F3F0] p-3.5 text-left transition-colors hover:border-[#0F6E5C]"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-bold text-[#0B5648]">
                        {queueTelemetry.inConsultation.tokenNumber}
                      </span>
                      <span className="text-sm font-semibold text-[#111C18]">
                        {queueTelemetry.inConsultation.patientName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#0B5648]/80">
                      Consulting: {selectedDoctor.name} · {selectedDoctor.room}
                    </p>
                  </div>
                  <UserCheck className="h-5 w-5 text-[#0F6E5C]" />
                </button>
              ) : (
                <div className="rounded-xl border border-dashed border-[#D4DAD2] bg-[#F7F8F6] p-3 text-xs text-[#55635D]">
                  Doctor is ready to call the next waiting token.
                </div>
              )}
            </div>

            {/* Waiting Queue */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#55635D]">
                <span>Waiting Line</span>
                <span>Est. Call Time</span>
              </div>
              {queueTelemetry.waitingList.length > 0 ? (
                <ul className="space-y-2">
                  {queueTelemetry.waitingList.map((apt) => {
                    const est = getPatientWaitEstimate(appointments, apt, selectedDoctor);
                    return (
                      <li key={apt.id}>
                        <button
                          type="button"
                          onClick={() => selectTrackedRecord(apt)}
                          className="flex w-full items-center justify-between rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] px-3 py-2.5 text-left transition-colors hover:border-[#0F6E5C] hover:bg-white"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#111C18] ring-1 ring-[#E2E6E1]">
                              {apt.tokenNumber}
                            </span>
                            <div>
                              <div className="text-sm font-medium text-[#111C18]">
                                {apt.patientName}
                              </div>
                              <div className="text-[11px] text-[#55635D]">
                                {selectedDoctor.name} · Slot {apt.appointmentSlot}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#0F6E5C]">
                              <Clock className="h-3 w-3" />
                              ~{est.approxWaitMins}m
                            </div>
                            <div className="text-[11px] text-[#55635D]">
                              {est.estimatedCallTime}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3 text-xs text-[#55635D]">
                  No patients currently waiting. Book now for immediate consultation!
                </div>
              )}
            </div>

            {/* Hold / Late / Review Later */}
            {queueTelemetry.holdList.length > 0 && (
              <div className="mt-4 border-t border-[#E2E6E1] pt-3">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9A4F1B]">
                  Held / Review Later (Non-blocking)
                </div>
                <div className="space-y-1.5">
                  {queueTelemetry.holdList.map((apt) => (
                    <button
                      key={apt.id}
                      type="button"
                      onClick={() => selectTrackedRecord(apt)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#F2D3B8] bg-[#FDF3EB] px-3 py-2 text-left text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#9A4F1B]">
                          {apt.tokenNumber}
                        </span>{' '}
                        <span className="font-medium text-[#111C18]">{apt.patientName}</span>
                      </div>
                      <AppointmentStatusBadge status={apt.status} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Recently Completed with Instant PDF link */}
            {queueTelemetry.completedList.length > 0 && (
              <div className="mt-4 border-t border-[#E2E6E1] pt-3">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#55635D]">
                  <span>Completed Today</span>
                  <span className="inline-flex items-center gap-1 text-[#1B7A4B]">
                    <Sparkles className="h-3 w-3" />
                    Verify Phone for PDFs
                  </span>
                </div>
                <div className="space-y-1.5">
                  {queueTelemetry.completedList.map((apt) => (
                    <button
                      key={apt.id}
                      type="button"
                      onClick={() => selectTrackedRecord(apt)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#E2E6E1] bg-white px-3 py-2 text-left text-xs hover:border-[#0F6E5C]"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#145C38]">
                          {apt.tokenNumber}
                        </span>{' '}
                        <span className="font-medium text-[#111C18]">{apt.patientName}</span>{' '}
                        <span className="text-[11px] text-[#55635D]">· {selectedDoctor.name}</span>
                      </div>
                      <span className="text-[11px] font-medium text-[#0F6E5C]">
                        Open Ticket
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
