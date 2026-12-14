import React, { useState } from 'react';
import { BedDouble, Stethoscope, UserPlus, X } from 'lucide-react';
import {
  DoctorProfile,
  InpatientCategory,
  InpatientDetails,
  PatientRecord,
} from '../types/clinic';
import { getTodayISO } from '../data/seedData';
import { getDayNameFromISO } from '../utils/clinicStore';

interface AddDoctorModalProps {
  existingCount: number;
  existingLoginIds: string[];
  onClose: () => void;
  onCreateDoctor: (doc: DoctorProfile) => void;
}

export const AddDoctorModal: React.FC<AddDoctorModalProps> = ({
  existingCount,
  existingLoginIds,
  onClose,
  onCreateDoctor,
}) => {
  const defaultPrefix = String.fromCharCode(65 + (existingCount % 26));
  const [name, setName] = useState('Dr. ');
  const [specialty, setSpecialty] = useState('');
  const [qualification, setQualification] = useState('MBBS, MD');
  const [regNo, setRegNo] = useState('');
  const [room, setRoom] = useState('Suite 105');
  const [avgConsultMins, setAvgConsultMins] = useState('15');
  const [baseFee, setBaseFee] = useState('700');
  const [whatsappNumber, setWhatsappNumber] = useState('+91');
  const [tokenPrefix, setTokenPrefix] = useState(defaultPrefix);
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLoginId = loginId.trim().toLowerCase();
    if (!name.trim() || !specialty.trim() || !cleanLoginId || !loginPassword.trim()) {
      setError('Name, specialty, Login ID, and Password are required.');
      return;
    }
    if (existingLoginIds.some((id) => id.trim().toLowerCase() === cleanLoginId)) {
      setError(`Login ID "${cleanLoginId}" is already assigned to another doctor.`);
      return;
    }
    setError('');
    const cleanPrefix = (tokenPrefix.trim().toUpperCase().slice(0, 2) || defaultPrefix);
    const newDoc: DoctorProfile = {
      id: `doc-${Date.now()}`,
      name: name.trim(),
      specialty: specialty.trim(),
      qualification: qualification.trim() || 'MBBS',
      regNo: regNo.trim() || `MMC-2026-${Math.floor(10000 + Math.random() * 89999)}`,
      room: room.trim() || 'OPD Suite',
      avgConsultMins: Math.max(5, Number(avgConsultMins) || 15),
      baseFee: Math.max(0, Number(baseFee) || 500),
      whatsappNumber: whatsappNumber.trim() || '+919800000000',
      status: 'available',
      statusNote: 'Ready for consultations',
      tokenPrefix: cleanPrefix,
      loginId: cleanLoginId,
      loginPassword: loginPassword,
    };
    onCreateDoctor(newDoc);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C18]/45 p-4 backdrop-blur-[1px]">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E2E6E1] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#E2E6E1] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F3F0] text-[#0F6E5C]">
              <Stethoscope className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#111C18]">Add New Doctor</h3>
              <p className="text-xs text-[#55635D]">
                Appears immediately on Patient Booking &amp; Doctor Admin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Doctor modal"
            className="rounded-lg p-1.5 text-[#55635D] hover:bg-[#F1F3EF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Doctor Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Rajesh Thorat"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Specialty *
              </label>
              <input
                type="text"
                required
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="Cardiology & Critical Care"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Qualification
              </label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Medical Reg. No
              </label>
              <input
                type="text"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                placeholder="MMC-2020-55102"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Room / Suite
              </label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                WhatsApp Number
              </label>
              <input
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Base Fee (INR)
              </label>
              <input
                type="number"
                min={0}
                value={baseFee}
                onChange={(e) => setBaseFee(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Avg Mins / Pt
              </label>
              <input
                type="number"
                min={5}
                value={avgConsultMins}
                onChange={(e) => setAvgConsultMins(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Token Prefix
              </label>
              <input
                type="text"
                maxLength={2}
                value={tokenPrefix}
                onChange={(e) => setTokenPrefix(e.target.value.toUpperCase())}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs uppercase"
              />
            </div>
          </div>

          <div className="grid gap-3 rounded-xl border border-[#E2E6E1] bg-[#F7F8F6] p-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Doctor Login ID *
              </label>
              <input
                type="text"
                required
                value={loginId}
                onChange={(e) => {
                  setLoginId(e.target.value);
                  setError('');
                }}
                placeholder="e.g. rajesh"
                className="min-h-[38px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Doctor Password *
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => {
                  setLoginPassword(e.target.value);
                  setError('');
                }}
                placeholder="Set separate password"
                className="min-h-[38px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E6E1]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-[#D4DAD2] px-4 text-xs font-semibold text-[#55635D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[#0F6E5C] px-4 text-xs font-semibold text-white hover:bg-[#0B5648]"
            >
              Save &amp; Add Doctor
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddOfflinePatientModalProps {
  doctor: DoctorProfile;
  onClose: () => void;
  onCreateOfflinePatient: (payload: {
    patientName: string;
    phone: string;
    age: number;
    gender: 'Female' | 'Male' | 'Other';
    chiefComplaint: string;
    patientNote: string;
    slot: string;
    startImmediately: boolean;
  }) => void;
}

export const AddOfflinePatientModal: React.FC<AddOfflinePatientModalProps> = ({
  doctor,
  onClose,
  onCreateOfflinePatient,
}) => {
  const nowSlot = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [age, setAge] = useState('35');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Male');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [patientNote, setPatientNote] = useState('');
  const [slot, setSlot] = useState(nowSlot);
  const [startImmediately, setStartImmediately] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim() || !phone.trim()) return;
    onCreateOfflinePatient({
      patientName: patientName.trim(),
      phone: phone.trim(),
      age: Math.max(1, Number(age) || 35),
      gender,
      chiefComplaint: chiefComplaint.trim() || 'Offline Walk-in OPD Consultation',
      patientNote: patientNote.trim(),
      slot,
      startImmediately,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C18]/45 p-4 backdrop-blur-[1px]">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E2E6E1] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#E2E6E1] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F3F0] text-[#0F6E5C]">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#111C18]">
                Add Offline / Walk-in Patient
              </h3>
              <p className="text-xs text-[#55635D]">
                Assigns next token under {doctor.name} ({doctor.tokenPrefix}-XX)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Offline Patient modal"
            className="rounded-lg p-1.5 text-[#55635D] hover:bg-[#F1F3EF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Patient Full Name *
              </label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="e.g. Suresh Patil"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">
                Contact / WhatsApp Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+9198XXXXXXXX"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">Age</label>
              <input
                type="number"
                min={1}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Female' | 'Male' | 'Other')}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">Check-in Time</label>
              <input
                type="text"
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111C18]">
              Chief Complaint
            </label>
            <input
              type="text"
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="Walk-in symptoms or reason for visit"
              className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111C18]">
              Reception / Patient Note (Optional)
            </label>
            <input
              type="text"
              value={patientNote}
              onChange={(e) => setPatientNote(e.target.value)}
              placeholder="Allergies, vitals note, or urgent priority note"
              className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E6E1] bg-[#F7F8F6] p-3 text-xs font-medium text-[#111C18]">
            <input
              type="checkbox"
              checked={startImmediately}
              onChange={(e) => setStartImmediately(e.target.checked)}
              className="h-4 w-4 accent-[#0F6E5C]"
            />
            Start consultation immediately in Workbench after registering
          </label>

          <div className="flex justify-end gap-2 border-t border-[#E2E6E1] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-[#D4DAD2] px-4 text-xs font-semibold text-[#55635D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[#0F6E5C] px-4 text-xs font-semibold text-white hover:bg-[#0B5648]"
            >
              Register Walk-in Patient
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AdmitInpatientModalProps {
  patient: PatientRecord;
  onClose: () => void;
  onConfirmAdmit: (details: InpatientDetails) => void;
}

export const AdmitInpatientModal: React.FC<AdmitInpatientModalProps> = ({
  patient,
  onClose,
  onConfirmAdmit,
}) => {
  const defaultDate = patient.inpatientDetails?.admittedDate || getTodayISO();
  const defaultTime =
    patient.inpatientDetails?.admittedTime ||
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const [category, setCategory] = useState<InpatientCategory>(
    patient.inpatientDetails?.category || 'Admit'
  );
  const [admittedDate, setAdmittedDate] = useState(defaultDate);
  const [admittedTime, setAdmittedTime] = useState(defaultTime);
  const [admittedDay, setAdmittedDay] = useState(
    patient.inpatientDetails?.admittedDay || getDayNameFromISO(defaultDate)
  );
  const [wardOrBed, setWardOrBed] = useState(patient.inpatientDetails?.wardOrBed || 'Ward A · Bed 04');
  const [stayNotes, setStayNotes] = useState(patient.inpatientDetails?.stayNotes || '');

  const handleDateChange = (newDate: string) => {
    setAdmittedDate(newDate);
    const computedDay = getDayNameFromISO(newDate);
    if (computedDay) setAdmittedDay(computedDay);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmAdmit({
      category,
      admittedDate,
      admittedTime,
      admittedDay: admittedDay || getDayNameFromISO(admittedDate),
      wardOrBed: wardOrBed.trim(),
      stayNotes: stayNotes.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C18]/45 p-4 backdrop-blur-[1px]">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E2E6E1] bg-white p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#E2E6E1] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EBF3FD] text-[#1D4E89]">
              <BedDouble className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#111C18]">
                Move to Multi-Day Inpatient Stay
              </h3>
              <p className="text-xs text-[#55635D]">
                {patient.tokenNumber} · {patient.patientName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admit modal"
            className="rounded-lg p-1.5 text-[#55635D] hover:bg-[#F1F3EF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
              Hospital Stay Category *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['Admit', 'ICU', 'Critical'] as InpatientCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] rounded-lg border text-xs font-semibold transition-colors ${
                    category === cat
                      ? cat === 'Critical'
                        ? 'border-[#B9382C] bg-[#FCEEEC] text-[#8F281F]'
                        : cat === 'ICU'
                        ? 'border-[#C86D2D] bg-[#FDF3EB] text-[#9A4F1B]'
                        : 'border-[#1D4E89] bg-[#EBF3FD] text-[#1D4E89]'
                      : 'border-[#D4DAD2] bg-white text-[#55635D]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">Date *</label>
              <input
                type="date"
                required
                value={admittedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">Time *</label>
              <input
                type="text"
                required
                value={admittedTime}
                onChange={(e) => setAdmittedTime(e.target.value)}
                placeholder="08:30 PM"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111C18]">Day *</label>
              <input
                type="text"
                required
                value={admittedDay}
                onChange={(e) => setAdmittedDay(e.target.value)}
                placeholder="Sunday"
                className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111C18]">
              Ward / Bed Number
            </label>
            <input
              type="text"
              value={wardOrBed}
              onChange={(e) => setWardOrBed(e.target.value)}
              placeholder="e.g. ICU Bed 02 / General Ward 3"
              className="min-h-[40px] w-full rounded-lg border border-[#D4DAD2] px-3 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111C18]">
              Monitoring / Stay Notes
            </label>
            <textarea
              rows={2}
              value={stayNotes}
              onChange={(e) => setStayNotes(e.target.value)}
              placeholder="IV fluids, vitals every 2 hrs, multi-day observation..."
              className="w-full rounded-lg border border-[#D4DAD2] p-2.5 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E6E1] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-[#D4DAD2] px-4 text-xs font-semibold text-[#55635D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[#1D4E89] px-4 text-xs font-semibold text-white hover:bg-[#163D6B]"
            >
              Move to {category}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
