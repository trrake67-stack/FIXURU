import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, MapPin, Phone, Send } from 'lucide-react';
import { api, subscribeEvents, type Complaint } from '../lib/api.ts';
import { formatRelativeDate } from '../lib/civic.ts';
import { PhotoCapture } from '../components/app/PhotoCapture.tsx';
import { Alert, Card, Empty, Page, PageTitle, Spinner, Stat, StatusTag, Tabs } from '../components/app/ui.tsx';

export function WorkerPortal() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [meName, setMeName] = useState('');
  const [meDept, setMeDept] = useState<string | null>(null);
  const [meWard, setMeWard] = useState<string | null>(null);
  const [meId, setMeId] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'incoming' | 'active' | 'completed'>('incoming');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [notePhoto, setNotePhoto] = useState<string | null>(null);
  const [evidenceMode, setEvidenceMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');

  const load = () => {
    api
      .getWorkerWorkspace()
      .then((res) => {
        setComplaints(res.complaints);
        setMeId(res.me.id);
        setMeName(res.me.full_name);
        setMeDept(res.me.department_id);
        setMeWard(res.me.ward_no);
      })
      .catch((err) => setErrMsg(err instanceof Error ? err.message : 'Unable to load workspace.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    return subscribeEvents(() => load());
  }, []);

  const incoming = complaints.filter(
    (c) =>
      !c.assigned_worker_id &&
      c.status !== 'resolved' &&
      c.status !== 'evidence_submitted' &&
      c.status !== 'under_review',
  );
  const active = complaints.filter(
    (c) =>
      (c.assigned_worker_id === meId || (!meId && c.assigned_worker_id)) &&
      ['worker_assigned', 'work_in_progress'].includes(c.status),
  );
  const completed = complaints.filter((c) =>
    ['evidence_submitted', 'under_review', 'resolved'].includes(c.status),
  );

  const visibleList = tab === 'incoming' ? incoming : tab === 'active' ? active : completed;
  const selected = complaints.find((c) => c.id === selectedId) || visibleList[0] || null;

  const handleClaim = async (id: string) => {
    setBusy(true);
    setErrMsg('');
    setOkMsg('');
    try {
      await api.acknowledgeComplaint(id);
      setOkMsg('Ticket claimed and moved to your active field tasks.');
      setTab('active');
      setSelectedId(id);
      load();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not claim complaint.');
    } finally {
      setBusy(false);
    }
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setErrMsg('');
    setOkMsg('');
    try {
      if (evidenceMode) {
        if (!notePhoto) {
          setErrMsg('Attach a completion photo first before submitting evidence.');
          setBusy(false);
          return;
        }
        await api.submitCompletionEvidence(selected.id, noteText.trim(), notePhoto);
        setOkMsg('Completion photo evidence logged — ticket marked Resolved and open for citizen verification.');
        setTab('completed');
      } else {
        await api.addWorkerNote(selected.id, noteText.trim(), notePhoto);
        setOkMsg('Field progress note logged.');
      }
      setNoteText('');
      setNotePhoto(null);
      setEvidenceMode(false);
      load();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Page>
        <Spinner label="Loading Field Worker Desk..." />
      </Page>
    );
  }

  return (
    <Page>
      <PageTitle
        eyebrow={`${meDept || 'MUNICIPAL'} FIELD DESK · WARD ${meWard || 'ALL'}`}
        title={`Welcome, ${meName || 'Field Engineer'}`}
        subtitle="Claim incoming ward tickets, log on-site repair notes, and upload after-repair photo evidence."
      />

      <div className="grid grid-cols-3 gap-4 mb-6">
        <Stat label="Worker Team Queue" value={incoming.length} hint="Auto-assigned & ready to claim" />
        <Stat label="My Active Tasks" value={active.length} hint="On-site field work" />
        <Stat label="Completed" value={completed.length} hint="Photo proof uploaded" />
      </div>

      {errMsg && (
        <div className="mb-4">
          <Alert variant="error">{errMsg}</Alert>
        </div>
      )}
      {okMsg && (
        <div className="mb-4">
          <Alert variant="success">{okMsg}</Alert>
        </div>
      )}

      <div className="mb-5">
        <Tabs
          value={tab}
          onChange={(v) => {
            setTab(v);
            setSelectedId(null);
          }}
          items={[
            { id: 'incoming', label: 'Worker Team Queue', count: incoming.length },
            { id: 'active', label: 'My Active Tasks', count: active.length },
            { id: 'completed', label: 'Completed Repairs', count: completed.length },
          ]}
        />
      </div>

      {visibleList.length === 0 ? (
        <Empty
          title="Queue Empty"
          body="No tickets currently match this stage. Switch tabs above or refresh live city alerts."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {visibleList.map((c) => {
              const isSelected = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left glass-panel rounded-2xl p-4 transition cursor-pointer ${
                    isSelected ? 'ring-2 ring-signal bg-white' : 'hover:bg-white/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] uppercase text-muted">
                      {c.reference} · {c.department_id} · Ward {c.ward_no || '—'}
                    </span>
                    <StatusTag status={c.status} />
                  </div>
                  <div className="font-bold text-sm text-ink mt-1.5">{c.title}</div>
                  <div className="text-xs text-muted mt-1 flex items-center justify-between">
                    <span className="truncate flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-signal shrink-0" /> {c.ward_name || c.address}
                    </span>
                    <span className="font-mono-tech text-[10px] ml-2 shrink-0">
                      {formatRelativeDate(c.updated_at)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="lg:col-span-7">
              <Card className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-ink/10">
                  <div>
                    <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal">
                      {selected.reference} · {selected.category}
                    </div>
                    <h2 className="font-display text-2xl uppercase mt-1">{selected.title}</h2>
                    <p className="text-sm text-muted mt-1">{selected.address}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-mono-tech text-ink/80">
                      <span>Worker Team: {selected.assigned_team_name || 'Department Standby'}</span>
                      <span>·</span>
                      <span>Reporter: {selected.citizen_name}</span>
                      {selected.citizen_phone && (
                        <span className="inline-flex items-center gap-1 text-signal font-semibold">
                          <Phone className="w-3 h-3" /> {selected.citizen_phone}
                        </span>
                      )}
                    </div>
                  </div>
                  <Link to={`/reports/${selected.id}`} className="btn-outline !py-2 !px-3.5">
                    Full Dossier →
                  </Link>
                </div>

                {selected.photo_data_url && (
                  <img
                    src={selected.photo_data_url}
                    alt={selected.title}
                    className="w-full h-52 object-cover rounded-2xl border border-ink/10"
                  />
                )}

                {!selected.assigned_worker_id && selected.status !== 'resolved' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleClaim(selected.id)}
                    className="btn-primary w-full"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    {busy ? 'Claiming...' : 'Claim Assignment & Start Field Work'}
                  </button>
                ) : selected.status !== 'resolved' ? (
                  <form onSubmit={handleActionSubmit} className="space-y-4 pt-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEvidenceMode(false)}
                        className={`px-3.5 py-2 rounded-xl font-mono-tech text-[11px] uppercase cursor-pointer ${
                          !evidenceMode ? 'bg-ink text-white' : 'bg-ink/8 text-muted'
                        }`}
                      >
                        Log Progress Note
                      </button>
                      <button
                        type="button"
                        onClick={() => setEvidenceMode(true)}
                        className={`px-3.5 py-2 rounded-xl font-mono-tech text-[11px] uppercase cursor-pointer ${
                          evidenceMode ? 'bg-civic-green text-white' : 'bg-ink/8 text-muted'
                        }`}
                      >
                        Submit Final Evidence
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      required
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder={
                        evidenceMode
                          ? 'Describe the completed repair (e.g. cold-mix patched and compacted)...'
                          : 'Log site inspection update or material dispatch status...'
                      }
                      className="w-full px-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                    />

                    <PhotoCapture
                      value={notePhoto}
                      onChange={setNotePhoto}
                      label={evidenceMode ? 'Required Completion Photo Proof' : 'Optional Site Progress Photo'}
                    />

                    <button type="submit" disabled={busy} className="btn-primary w-full">
                      {evidenceMode ? <CheckCircle2 className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                      {busy
                        ? 'Uploading...'
                        : evidenceMode
                          ? 'Submit Completion Proof & Resolve Ticket'
                          : 'Save Field Progress Note'}
                    </button>
                  </form>
                ) : (
                  <Alert variant="success">This repair has been verified and resolved.</Alert>
                )}
              </Card>
            </div>
          )}
        </div>
      )}
    </Page>
  );
}
