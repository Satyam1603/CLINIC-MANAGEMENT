import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Stethoscope } from 'lucide-react';
import { DoctorProfile } from '../types/clinic';

interface DoctorLoginProps {
  clinicName: string;
  doctors: DoctorProfile[];
  expectedPin: string;
  expectedPassword?: string;
  onLoginSuccess: (doctorId: string) => void;
}

export const DoctorLogin: React.FC<DoctorLoginProps> = ({
  clinicName,
  doctors,
  expectedPin,
  expectedPassword,
  onLoginSuccess,
}) => {
  const [selectedDoctorId, setSelectedDoctorId] = useState(doctors[0]?.id || '');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const entered = pin.trim();
    const matchesPin = entered === expectedPin.trim();
    const matchesPwd = Boolean(expectedPassword && entered === expectedPassword.trim());
    if (!matchesPin && !matchesPwd) {
      setError('Incorrect hospital password or Admin PIN.');
      return;
    }
    setError('');
    onLoginSuccess(selectedDoctorId);
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-[#E2E6E1] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3F0] text-[#0F6E5C]">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#111C18]">Doctor Admin Sign-In</h1>
            <p className="text-xs text-[#55635D]">
              {clinicName} · Queue, Rx, Wards &amp; 12 AM Excel Dispatch
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
              Select Consulting Physician
            </label>
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
            >
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} — {doc.specialty}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-[#111C18]">
                Admin PIN or Hospital Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setPin(expectedPin);
                  setError('');
                }}
                className="text-xs font-medium text-[#0F6E5C] hover:underline"
              >
                Fill PIN ({expectedPin})
              </button>
            </div>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
              <input
                type="password"
                required
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  setError('');
                }}
                placeholder="Enter Admin PIN or Password"
                className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 font-mono text-sm text-[#111C18] focus:border-[#0F6E5C]"
              />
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
            Sign In to Doctor Console
          </button>
        </form>
      </div>
    </div>
  );
};
