import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, Mail, Phone, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api, type WardSummary } from '../lib/api.ts';
import { DEPARTMENTS } from '../lib/civic.ts';
import { Alert, Card, Field, Page, PageTitle } from '../components/app/ui.tsx';

export function SignIn() {
  const { user, signIn, homeFor } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const nextPath = (location.state as { from?: string } | null)?.from;

  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [accountType, setAccountType] = useState<'citizen' | 'staff'>('citizen');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [departmentId, setDepartmentId] = useState('GBA');
  const [wardNo, setWardNo] = useState('293');
  const [wards, setWards] = useState<WardSummary[]>([]);

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [resolvedEmail, setResolvedEmail] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(nextPath || homeFor(user.role), { replace: true });
    }
  }, [user, navigate, nextPath, homeFor]);

  useEffect(() => {
    api
      .getWardsSummary()
      .then((res) => setWards(res.wards))
      .catch(() => {});
  }, []);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      const res = await api.sendOtp({
        mode,
        accountType,
        ...(mode === 'signUp' ? { email: email.trim().toLowerCase() } : {}),
        phone: phone.trim(),
        fullName: fullName.trim(),
        departmentId,
        wardNo,
      });
      setResolvedEmail(res.email);
      setMaskedEmail(res.maskedEmail || res.email);
      setInfoMsg(res.message);
      setStep('otp');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not send Gmail OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setBusy(true);
    try {
      const res = await api.verifyOtp({
        email: resolvedEmail || (mode === 'signUp' ? email.trim().toLowerCase() : undefined),
        phone: phone.trim(),
        code: otpCode.trim(),
        accountType,
      });
      signIn(res.token, res.profile);
      navigate(nextPath || homeFor(res.profile.role), { replace: true });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Invalid Gmail OTP code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageTitle
        eyebrow="Phone Login · Gmail OTP"
        title={mode === 'signIn' ? 'Sign In With Phone' : 'Create Civic Account'}
        subtitle={
          mode === 'signIn'
            ? 'Enter only your registered phone number — your 6-digit verification code is delivered straight to your linked Gmail.'
            : 'Register your Gmail and phone number once for direct phone login with Gmail OTP verification.'
        }
        action={
          <Link to="/admin/signin" className="btn-outline">
            Admin Login →
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-5 border-b border-ink/10">
              <div className="flex gap-1.5 p-1 rounded-xl bg-ink/8">
                <button
                  type="button"
                  onClick={() => {
                    setAccountType('citizen');
                    setStep('email');
                    setErrMsg('');
                  }}
                  className={`px-3.5 py-2 rounded-lg font-mono-tech text-[11px] uppercase cursor-pointer transition ${
                    accountType === 'citizen' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  Citizen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountType('staff');
                    setStep('email');
                    setErrMsg('');
                  }}
                  className={`px-3.5 py-2 rounded-lg font-mono-tech text-[11px] uppercase cursor-pointer transition ${
                    accountType === 'staff' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  Field Worker
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMode((m) => (m === 'signIn' ? 'signUp' : 'signIn'));
                  setStep('email');
                  setErrMsg('');
                  setInfoMsg('');
                }}
                className="font-mono-tech text-[11px] uppercase tracking-wider text-signal hover:underline cursor-pointer flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {mode === 'signIn' ? 'Need an account? Register' : 'Already registered? Sign In'}
              </button>
            </div>

            {errMsg && (
              <div className="mb-4">
                <Alert variant="error">{errMsg}</Alert>
              </div>
            )}
            {infoMsg && (
              <div className="mb-4">
                <Alert variant="success">{infoMsg}</Alert>
              </div>
            )}

            {step === 'email' ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                {mode === 'signUp' && (
                  <>
                    <Field label="Full Name">
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Trisha K"
                        className="w-full px-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                      />
                    </Field>

                    <Field label="Gmail Address" hint="Must end in @gmail.com">
                      <div className="relative">
                        <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="yourname@gmail.com"
                          className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                        />
                      </div>
                    </Field>
                  </>
                )}

                <Field
                  label="Phone Number"
                  hint={
                    mode === 'signIn'
                      ? 'Only phone number needed · 6-digit OTP is sent to your linked Gmail'
                      : '10-digit mobile · enables direct phone login'
                  }
                >
                  <div className="relative">
                    <Phone className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="7204636282 or +91 72046 36282"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                    />
                  </div>
                </Field>

                {mode === 'signUp' && accountType === 'staff' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Department">
                      <select
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Assigned Ward">
                      <select
                        value={wardNo}
                        onChange={(e) => setWardNo(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                      >
                        {wards.length > 0 ? (
                          wards.map((w) => (
                            <option key={w.ward_no} value={w.ward_no}>
                              Ward {w.ward_no} · {w.ward_name}
                            </option>
                          ))
                        ) : (
                          <option value="293">Ward 293 · Indiranagar</option>
                        )}
                      </select>
                    </Field>
                  </div>
                )}

                <button type="submit" disabled={busy} className="btn-primary w-full mt-2">
                  {busy ? 'Sending Gmail OTP...' : 'Send 6-Digit Gmail OTP'} <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <Field label="Enter 6-Digit Code Sent To" hint={maskedEmail || phone}>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-lg font-mono-tech tracking-[0.35em]"
                    />
                  </div>
                </Field>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setOtpCode('');
                    }}
                    className="btn-outline"
                  >
                    {mode === 'signIn' ? 'Change Phone' : 'Change Details'}
                  </button>
                  <button type="submit" disabled={busy || otpCode.length !== 6} className="btn-primary flex-1">
                    {busy ? 'Verifying...' : 'Verify & Continue'} <ShieldCheck className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <Card>
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal">
              Gmail OTP Delivery
            </span>
            <h3 className="font-display text-lg uppercase mt-2">Secure Passwordless Access</h3>
            <p className="text-sm text-muted mt-2 leading-relaxed">
              Citizens and Field Workers verify identity using a 6-digit single-use code sent via Gmail SMTP. Codes expire
              after 10 minutes.
            </p>
          </Card>
        </div>
      </div>
    </Page>
  );
}
