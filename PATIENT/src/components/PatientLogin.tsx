import React, { useState } from 'react';
import { Activity, ArrowRight, Building2, Phone, User } from 'lucide-react';
import { PatientSession } from '../types/patient';
import { normalizePhoneDigits, sanitizeSlug } from '../utils/patientStore';

interface PatientLoginProps {
  urlSlug: string | null;
  errorNotice?: string;
  onStartSession: (session: PatientSession) => void;
}

export const PatientLogin: React.FC<PatientLoginProps> = ({
  urlSlug,
  errorNotice,
  onStartSession,
}) => {
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [clinicSlugInput, setClinicSlugInput] = useState(urlSlug || 'thoratclinic');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = patientName.trim();
    const digits = normalizePhoneDigits(phone);
    const slug = sanitizeSlug(urlSlug || clinicSlugInput) || 'thoratclinic';

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (digits.length < 7) {
      setError('Please enter a valid mobile number (at least 7 digits).');
      return;
    }
    setError('');
    onStartSession({
      patientName: cleanName,
      phone: phone.trim(),
      clinicSlug: slug,
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F8F6] px-4 py-8 text-[#111C18]">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E6E1] bg-white p-6 sm:p-8 shadow-xs">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F6E5C] text-white">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#111C18]">Patient Portal Sign-In</h1>
            <p className="text-xs text-[#55635D]">
              Enter your name &amp; mobile number to book appointments and track your live token
            </p>
          </div>
        </div>

        {errorNotice && (
          <div className="mb-4 rounded-xl border border-[#F2D3B8] bg-[#FDF3EB] px-3.5 py-2.5 text-xs font-medium text-[#9A4F1B]">
            {errorNotice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
              Patient Full Name *
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => {
                  setPatientName(e.target.value);
                  setError('');
                }}
                placeholder="e.g. Priya Sharma"
                className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
              Mobile Number *
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setError('');
                }}
                placeholder="+9198XXXXXXXX"
                className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 font-mono text-sm text-[#111C18] focus:border-[#0F6E5C]"
              />
            </div>
          </div>

          {!urlSlug && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
                Clinic Link Code
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
                <input
                  type="text"
                  value={clinicSlugInput}
                  onChange={(e) => {
                    setClinicSlugInput(e.target.value);
                    setError('');
                  }}
                  placeholder="thoratclinic"
                  className="min-h-[42px] w-full rounded-lg border border-[#D4DAD2] bg-[#F7F8F6] pl-9 pr-3 font-mono text-xs text-[#111C18] focus:border-[#0F6E5C]"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#55635D]">
                Leave as default or enter the clinic code shared by your hospital.
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#F2C7C2] bg-[#FCEEEC] px-3 py-2 text-xs font-medium text-[#8F281F]">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6E5C] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0B5648]"
          >
            Open Patient Portal
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
