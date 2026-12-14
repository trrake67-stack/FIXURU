import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MapPin, Phone, ThumbsDown, ThumbsUp, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api, subscribeEvents, type Complaint } from '../lib/api.ts';
import {
  formatDateTime,
  formatRelativeDate,
  LIFECYCLE_STEPS,
  STATUS_META,
  statusProgressPct,
  type ComplaintStatus,
} from '../lib/civic.ts';
import { CivicMap } from '../components/app/CivicMap.tsx';
import { Alert, Card, CategoryIcon, Page, PageTitle, Progress, Spinner, StatusTag } from '../components/app/ui.tsx';

export function TrackReport() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');
  const [voting, setVoting] = useState(false);

  const load = () => {
    if (!id) return;
    api
      .getComplaint(id)
      .then((res) => {
        setComplaint(res.complaint);
        setErrMsg('');
      })
      .catch((err) => setErrMsg(err instanceof Error ? err.message : 'Report not found.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    return subscribeEvents((_ev, payload) => {
      const p = payload as { id?: string } | null;
      if (!p?.id || p.id === id) load();
    });
  }, [id]);

  const handleVote = async (vote: 'yes' | 'no') => {
    if (!user) {
      navigate('/signin', { state: { from: `/reports/${id}` } });
      return;
    }
    if (!complaint) return;
    setVoting(true);
    setErrMsg('');
    try {
      const res = await api.voteComplaint(complaint.id, vote);
      setComplaint(res.complaint);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not save verification vote.');
    } finally {
      setVoting(false);
    }
  };

  if (loading) {
    return (
      <Page>
        <Spinner label="Loading civic tracking dossier..." />
      </Page>
    );
  }

  if (!complaint) {
    return (
      <Page>
        <Alert variant="error">{errMsg || 'Complaint record not found.'}</Alert>
        <Link to="/reports" className="btn-outline mt-4">
          <ArrowLeft className="w-4 h-4" /> Back to Reports
        </Link>
      </Page>
    );
  }

  const st = STATUS_META[complaint.status as ComplaintStatus] || STATUS_META.registered;
  const currentStep = st.step;
  const pct = statusProgressPct(complaint.status);

  return (
    <Page>
      <div className="mb-4">
        <Link to="/reports" className="inline-flex items-center gap-2 font-mono-tech text-xs uppercase text-muted hover:text-ink">
          <ArrowLeft className="w-3.5 h-3.5" /> All Reports
        </Link>
      </div>

      <PageTitle
        eyebrow={`${complaint.reference} · ${complaint.department_id}`}
        title={complaint.title}
        subtitle={complaint.description}
        action={<StatusTag status={complaint.status} />}
      />

      {errMsg && (
        <div className="mb-5">
          <Alert variant="error">{errMsg}</Alert>
        </div>
      )}

      {/* 9-Step Lifecycle Bar */}
      <Card className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-muted">
            9-Stage Resolution Pipeline
          </span>
          <span className="font-mono-tech text-xs font-semibold text-ink">{pct}% Complete</span>
        </div>
        <Progress pct={pct} color={st.color} />

        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 mt-5">
          {LIFECYCLE_STEPS.map((s, idx) => {
            const done = idx + 1 <= currentStep;
            return (
              <div
                key={s.key}
                className={`px-2.5 py-2 rounded-xl border text-center font-mono-tech text-[10px] uppercase ${
                  done
                    ? 'bg-ink text-white border-ink'
                    : 'bg-paper text-muted border-ink/10'
                }`}
              >
                {s.label}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Before & After Evidence */}
          <Card>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-muted mb-4">
              Photographic Evidence
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="font-mono-tech text-[10px] uppercase text-signal mb-1.5">
                  Before · Citizen Photo
                </div>
                {complaint.photo_data_url ? (
                  <img
                    src={complaint.photo_data_url}
                    alt="Citizen submission"
                    className="w-full h-56 object-cover rounded-2xl border border-ink/10"
                  />
                ) : (
                  <div className="h-56 rounded-2xl bg-ink/5 flex items-center justify-center text-xs text-muted">
                    No initial photo uploaded
                  </div>
                )}
              </div>

              <div>
                <div className="font-mono-tech text-[10px] uppercase text-civic-green mb-1.5">
                  After · Field Completion Proof
                </div>
                {complaint.completion_photo_url ? (
                  <img
                    src={complaint.completion_photo_url}
                    alt="Field completion evidence"
                    className="w-full h-56 object-cover rounded-2xl border border-ink/10"
                  />
                ) : (
                  <div className="h-56 rounded-2xl bg-ink/5 flex items-center justify-center text-xs text-muted px-4 text-center">
                    Awaiting field crew completion photo evidence
                  </div>
                )}
              </div>
            </div>

            {complaint.completion_note && (
              <div className="mt-4 p-3.5 rounded-2xl bg-civic-green/10 border border-civic-green/25 text-xs text-ink">
                <strong className="font-mono-tech uppercase text-[10px] text-civic-green block mb-1">
                  Field Crew Closing Note
                </strong>
                {complaint.completion_note}
              </div>
            )}

            {complaint.classification_reason && (
              <div className="mt-4 p-3.5 rounded-2xl bg-ink/5 text-xs text-muted">
                <strong className="font-mono-tech uppercase text-[10px] text-ink">AI Classification:</strong>{' '}
                {complaint.classification_reason}
                {complaint.classification_confidence
                  ? ` (${Math.round(complaint.classification_confidence * 100)}%)`
                  : ''}
              </div>
            )}
          </Card>

          {/* Citizen Verification Voting */}
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal">
                  Resident Verification
                </div>
                <h3 className="font-display text-xl uppercase mt-1">Is This Issue Fixed On Site?</h3>
                <p className="text-xs text-muted mt-1">
                  Voting "No" automatically reopens the ticket back to the assigned Worker Team for rework.
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={voting}
                  onClick={() => handleVote('yes')}
                  className={`px-4 py-2.5 rounded-full font-mono-tech text-xs flex items-center gap-2 border cursor-pointer transition ${
                    complaint.votes.user_vote === 'yes'
                      ? 'bg-civic-green text-white border-civic-green'
                      : 'bg-white border-ink/20 hover:bg-civic-green/10'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" /> Fixed ({complaint.votes.yes})
                </button>
                <button
                  type="button"
                  disabled={voting}
                  onClick={() => handleVote('no')}
                  className={`px-4 py-2.5 rounded-full font-mono-tech text-xs flex items-center gap-2 border cursor-pointer transition ${
                    complaint.votes.user_vote === 'no'
                      ? 'bg-signal text-white border-signal'
                      : 'bg-white border-ink/20 hover:bg-signal/10'
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" /> Needs Work ({complaint.votes.no})
                </button>
              </div>
            </div>
          </Card>

          {/* Audit Timeline */}
          <Card>
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-muted mb-5">
              Immutable Audit History
            </div>
            <div className="space-y-4">
              {complaint.history.map((h) => (
                <div key={h.id} className="flex gap-3.5 pb-4 border-b border-ink/10 last:border-b-0 last:pb-0">
                  <div className="w-7 h-7 rounded-full bg-ink text-white flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">
                        {h.actor_name}{' '}
                        <span className="font-mono-tech font-normal text-[10px] uppercase text-muted">
                          ({h.actor_role})
                        </span>
                      </span>
                      <span className="font-mono-tech text-[10px] text-muted">
                        {formatRelativeDate(h.created_at)}
                      </span>
                    </div>
                    <div className="mt-1">
                      <StatusTag status={h.status} />
                    </div>
                    <p className="text-sm text-ink/85 mt-1.5">{h.note}</p>
                    {h.photo_data_url && (
                      <img
                        src={h.photo_data_url}
                        alt="Timeline update"
                        className="mt-2.5 h-28 rounded-xl object-cover border border-ink/10"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right Metadata & Map */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="!p-4">
            <CivicMap
              markers={[
                {
                  id: complaint.id,
                  reference: complaint.reference,
                  category: complaint.category,
                  title: complaint.title,
                  address: complaint.address,
                  latitude: complaint.latitude,
                  longitude: complaint.longitude,
                  ward_no: complaint.ward_no,
                  ward_name: complaint.ward_name,
                  status: complaint.status,
                  department_id: complaint.department_id,
                  created_at: complaint.created_at,
                },
              ]}
              center={{ lat: Number(complaint.latitude), lng: Number(complaint.longitude) }}
              zoom={15}
              showWards
              highlightWardNo={complaint.ward_no}
              heightClass="h-[300px]"
            />
          </Card>

          <Card className="space-y-3.5 text-sm">
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-muted">
              Routing & Ward Details
            </div>
            <div className="flex items-center justify-between py-2 border-b border-ink/10">
              <span className="text-muted">Category</span>
              <span className="font-semibold flex items-center gap-1.5">
                <CategoryIcon category={complaint.category} className="w-4 h-4 text-signal" />
                {complaint.category}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-ink/10">
              <span className="text-muted">Ward</span>
              <span className="font-semibold">
                {complaint.ward_no ? `Ward ${complaint.ward_no} · ${complaint.ward_name}` : 'Bengaluru'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-ink/10">
              <span className="text-muted">Department</span>
              <span className="font-mono-tech text-xs font-semibold">{complaint.department_name}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-ink/10">
              <span className="text-muted">Assigned Worker Team</span>
              <span className="font-medium text-right">{complaint.assigned_team_name || 'Auto-routing nearest Worker Team'}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-ink/10">
              <span className="text-muted">Field Worker</span>
              <span className="font-medium flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-civic-green" />
                {complaint.assigned_worker_name || 'Unassigned'}
              </span>
            </div>
            <div className="py-2 border-b border-ink/10">
              <span className="text-muted block text-xs mb-1">Address</span>
              <span className="flex items-start gap-1.5 text-xs">
                <MapPin className="w-3.5 h-3.5 text-signal shrink-0 mt-0.5" />
                {complaint.address}
              </span>
            </div>
            {complaint.citizen_phone &&
              user &&
              (user.role === 'admin' || user.role === 'worker' || user.id === complaint.citizen_id) && (
                <div className="flex items-center justify-between py-2 border-b border-ink/10">
                  <span className="text-muted">Reporter Contact</span>
                  <span className="font-mono-tech text-xs font-medium flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-signal" />
                    {complaint.citizen_name} · {complaint.citizen_phone}
                  </span>
                </div>
              )}
            <div className="flex items-center justify-between pt-1 text-xs text-muted">
              <span>Filed</span>
              <span>{formatDateTime(complaint.created_at)}</span>
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}
