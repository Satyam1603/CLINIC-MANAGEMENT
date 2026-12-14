import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Stethoscope, User } from 'lucide-react';
import { DoctorProfile } from '../types/clinic';

interface DoctorLoginProps {
  clinicName: string;
  doctors: DoctorProfile[];
  onLoginSuccess: (doctorId: string) => void;
}

export const DoctorLogin: React.FC<DoctorLoginProps> = ({
  clinicName,
  doctors,
  onLoginSuccess,
}) => {
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-[#E2E6E1] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3F0] text-[#0F6E5C]">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#111C18]">Doctor Sign-In</h1>
            <p className="text-xs text-[#55635D]">
              {clinicName} · Individual Doctor Credentials Required
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
            <label className="mb-1.5 block text-xs font-semibold text-[#111C18]">
              Doctor Password
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55635D]" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="Enter your Doctor Password"
                className="min-h-[44px] w-full rounded-lg border border-[#D4DAD2] bg-white pl-9 pr-3 text-sm text-[#111C18] focus:border-[#0F6E5C]"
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
            Sign In to My Doctor Console
          </button>
        </form>
      </div>
    </div>
  );
};
