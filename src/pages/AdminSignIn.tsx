import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import { Alert, Card, Field, Page, PageTitle } from '../components/app/ui.tsx';

export function AdminSignIn() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setBusy(true);
    try {
      const res = await api.adminLogin({ email: email.trim().toLowerCase(), password });
      signIn(res.token, res.profile);
      navigate('/admin', { replace: true });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageTitle
        eyebrow="Municipal Command Access"
        title="Admin Sign In"
        subtitle="Restricted command access for Bengaluru ward routing, evidence review, and crew dispatch."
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
            <Field label="Administrator Email">
              <div className="relative">
                <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </div>
            </Field>

            <Field label="Admin Password">
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </div>
            </Field>

            <button type="submit" disabled={busy} className="btn-dark w-full mt-2">
              <Shield className="w-4 h-4 text-signal" />
              {busy ? 'Authenticating...' : 'Open Admin Console'}
            </button>
          </form>
        </Card>
      </div>
    </Page>
  );
}
