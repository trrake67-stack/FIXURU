import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import { Alert, Card, Field, Page, PageTitle, Spinner } from '../components/app/ui.tsx';

export function AdminSignIn() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [bootstrapped, setBootstrapped] = useState(true);
  const [adminHint, setAdminHint] = useState('fixuru.otp@gmail.com');

  const [fullName, setFullName] = useState('Municipal Administrator');
  const [email, setEmail] = useState('fixuru.otp@gmail.com');
  const [password, setPassword] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    api
      .adminStatus()
      .then((res) => {
        setBootstrapped(res.bootstrapped);
        setAdminHint(res.adminEmailHint);
        setEmail(res.adminEmailHint);
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setBusy(true);
    try {
      const res = bootstrapped
        ? await api.adminLogin({ email: email.trim().toLowerCase(), password })
        : await api.adminBootstrap({
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            password,
          });
      signIn(res.token, res.profile);
      navigate('/admin', { replace: true });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <Page>
        <Spinner label="Checking administrator configuration..." />
      </Page>
    );
  }

  return (
    <Page>
      <PageTitle
        eyebrow="Municipal Command Access"
        title={bootstrapped ? 'Admin Sign In' : 'First-Run Admin Setup'}
        subtitle={
          bootstrapped
            ? 'Restricted command access for Bengaluru ward routing, evidence review, and crew dispatch.'
            : `Set the initial administrator password for ${adminHint}.`
        }
        action={
          <Link to="/signin" className="btn-outline">
            ← Citizen / Worker OTP
          </Link>
        }
      />

      <div className="max-w-lg">
        <Card>
          {errMsg && (
            <div className="mb-4">
              <Alert variant="error">{errMsg}</Alert>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!bootstrapped && (
              <Field label="Administrator Full Name">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </Field>
            )}

            <Field label="Administrator Gmail">
              <div className="relative">
                <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={adminHint}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </div>
            </Field>

            <Field label={bootstrapped ? 'Admin Password' : 'Create Admin Password'}>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </div>
            </Field>

            <button type="submit" disabled={busy} className="btn-dark w-full mt-2">
              <Shield className="w-4 h-4 text-signal" />
              {busy
                ? 'Authenticating...'
                : bootstrapped
                  ? 'Open Admin Console'
                  : 'Complete Setup & Open Console'}
            </button>
          </form>
        </Card>
      </div>
    </Page>
  );
}
