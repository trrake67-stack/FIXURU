import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, LocateFixed, MapPin, Phone, Search, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api, type WardSummary } from '../lib/api.ts';
import { BENGALURU_CENTER, CATEGORIES, getGps, type CivicCategory } from '../lib/civic.ts';
import { PhotoCapture } from '../components/app/PhotoCapture.tsx';
import { CivicMap } from '../components/app/CivicMap.tsx';
import { Alert, Card, CategoryIcon, Field, Page, PageTitle } from '../components/app/ui.tsx';

interface AddressRecommendation {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
  lat: number | null;
  lon: number | null;
}

export function NewReport() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoSource, setPhotoSource] = useState<'camera' | 'upload' | null>(null);

  const [category, setCategory] = useState<CivicCategory>('Potholes');
  const [aiPredictedCategory, setAiPredictedCategory] = useState<CivicCategory | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiConfidence, setAiConfidence] = useState<number | null>(null);

  const [pin, setPin] = useState<{ lat: number; lng: number }>(BENGALURU_CENTER);
  const [pinResolved, setPinResolved] = useState(false);
  const [ward, setWard] = useState<WardSummary | null>(null);
  const [address, setAddress] = useState('');
  const [userTypedAddress, setUserTypedAddress] = useState(false);
  const [locBusy, setLocBusy] = useState(false);

  const [recommendations, setRecommendations] = useState<AddressRecommendation[]>([]);
  const [recOpen, setRecOpen] = useState(false);
  const [recLoading, setRecLoading] = useState(false);
  const sessionTokenRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
  );
  const lastQueryRef = useRef<string>('');
  const skipNextAutocompleteRef = useRef<boolean>(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [errMsg, setErrMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?.phone) {
      setPhone((prev) => prev || user.phone || '');
    }
  }, [user?.phone]);

  // Debounced address recommendations when typing in the address field
  useEffect(() => {
    const trimmed = address.trim();
    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      return;
    }
    if (!userTypedAddress || trimmed.length < 2) {
      setRecommendations([]);
      setRecOpen(false);
      return;
    }
    if (lastQueryRef.current === trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastQueryRef.current = trimmed;
      setRecLoading(true);
      api
        .placesAutocomplete(trimmed, sessionTokenRef.current)
        .then((res) => {
          if (cancelled) return;
          setRecommendations(res.suggestions || []);
          setRecOpen((res.suggestions || []).length > 0);
        })
        .catch(() => {
          if (cancelled) return;
          setRecommendations([]);
        })
        .finally(() => {
          if (!cancelled) setRecLoading(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [address, userTypedAddress]);

  const runAiClassify = async (imgDataUrl: string) => {
    setAiBusy(true);
    setAiNote(null);
    setAiError(null);
    setAiPredictedCategory(null);
    setErrMsg('');
    try {
      const res = await api.suggestCategory(imgDataUrl);
      const predicted = res.category as CivicCategory;
      setCategory(predicted);
      setAiPredictedCategory(predicted);
      setAiNote(res.reason);
      setAiConfidence(res.confidence);
      if (res.suggestedTitle) setTitle(res.suggestedTitle);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'AI could not classify this photo automatically. Please select a category below.',
      );
    } finally {
      setAiBusy(false);
    }
  };

  const updateLocation = async (lat: number, lng: number) => {
    setPin({ lat, lng });
    setPinResolved(true);
    setLocBusy(true);
    try {
      const res = await api.reverseGeocode(lat, lng);
      if (res.address) {
        skipNextAutocompleteRef.current = true;
        setAddress(res.address);
      }
      setWard(res.ward);
    } catch {
      // keep coordinates even if reverse geocode fails
    } finally {
      setLocBusy(false);
    }
  };

  const detectCurrentGps = async () => {
    setErrMsg('');
    setLocBusy(true);
    try {
      const { lat, lon } = await getGps();
      await updateLocation(lat, lon);
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? `${err.message} Type an address or pick your pin on the map below.`
          : 'Unable to detect GPS location automatically.',
      );
      setLocBusy(false);
    }
  };

  const handlePhotoChange = (dataUrl: string | null, source?: 'camera' | 'upload') => {
    setPhoto(dataUrl);
    if (!dataUrl) {
      setPhotoSource(null);
      setAiNote(null);
      setAiError(null);
      setAiConfidence(null);
      setAiPredictedCategory(null);
      return;
    }

    setPhotoSource(source || 'upload');
    runAiClassify(dataUrl);

    if (source === 'camera') {
      // Auto-track GPS and fill address + ward when photo is captured live
      setUserTypedAddress(false);
      setRecommendations([]);
      setRecOpen(false);
      detectCurrentGps();
    } else {
      // Upload flow: prompt user to type in address entry field; map appears as they type
      setUserTypedAddress(false);
      setPinResolved(false);
      setWard(null);
      skipNextAutocompleteRef.current = true;
      setAddress('');
      setRecommendations([]);
      setRecOpen(false);
    }
  };

  const handleSelectRecommendation = async (rec: AddressRecommendation) => {
    skipNextAutocompleteRef.current = true;
    setAddress(rec.description);
    setRecOpen(false);
    setRecommendations([]);
    setLocBusy(true);
    setErrMsg('');

    try {
      if (rec.lat !== null && rec.lon !== null) {
        setPin({ lat: rec.lat, lng: rec.lon });
        setPinResolved(true);
        const wRes = await api.lookupWard(rec.lat, rec.lon);
        setWard(wRes.ward);
      } else {
        const res = await api.forwardGeocode(rec.description, rec.placeId);
        setPin({ lat: res.lat, lng: res.lon });
        setPinResolved(true);
        setWard(res.ward);
        if (res.address) {
          skipNextAutocompleteRef.current = true;
          setAddress(res.address);
        }
      }
      sessionTokenRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to locate selected recommendation.');
    } finally {
      setLocBusy(false);
    }
  };

  const handleManualAddressLookup = async () => {
    if (address.trim().length < 2) return;
    setLocBusy(true);
    setErrMsg('');
    setRecOpen(false);
    try {
      const res = await api.forwardGeocode(address.trim());
      setPin({ lat: res.lat, lng: res.lon });
      setPinResolved(true);
      setWard(res.ward);
      if (res.address) {
        skipNextAutocompleteRef.current = true;
        setAddress(res.address);
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not geocode that Bengaluru address.');
    } finally {
      setLocBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setSubmitting(true);
    try {
      const res = await api.createComplaint({
        category,
        title: title.trim(),
        description: description.trim() || title.trim(),
        address: address.trim() || (ward ? `${ward.ward_name}, Ward ${ward.ward_no}, Bengaluru` : 'Bengaluru'),
        latitude: pin.lat,
        longitude: pin.lng,
        photoDataUrl: photo,
        citizenPhone: phone.trim(),
        classificationReason: aiNote,
        classificationConfidence: aiConfidence,
      });
      navigate(`/reports/${res.complaint.id}`, { replace: true });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not submit civic report.');
    } finally {
      setSubmitting(false);
    }
  };

  const showInlineMap =
    photoSource === 'camera' ||
    pinResolved ||
    (photoSource === 'upload' && userTypedAddress && address.trim().length > 0);

  return (
    <Page>
      <PageTitle
        eyebrow="Citizen Filing Desk"
        title="Report a Civic Issue"
        subtitle="Capture or upload an issue photo for Gemini AI classification, confirm your Bengaluru location, and route directly to the responsible municipal department."
      />

      {/* Stepper Indicator */}
      <div className="flex flex-wrap items-center gap-3 mb-7">
        {[
          { n: 1, label: '1. Photo, Category & Address' },
          { n: 2, label: '2. Pin & Ward Verification' },
          { n: 3, label: '3. Details & Submit' },
        ].map((item) => (
          <button
            key={item.n}
            type="button"
            onClick={() => setStep(item.n as 1 | 2 | 3)}
            className={`px-4 py-2 rounded-full font-mono-tech text-[11px] uppercase tracking-wider cursor-pointer transition ${
              step === item.n
                ? 'bg-ink text-white'
                : step > item.n
                  ? 'bg-civic-green/18 text-emerald-950'
                  : 'bg-ink/8 text-muted'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {errMsg && (
        <div className="mb-5">
          <Alert variant="error">{errMsg}</Alert>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6">
              <Card>
                <PhotoCapture value={photo} onChange={handlePhotoChange} />

                {aiBusy && (
                  <div className="mt-4 flex items-center gap-2 text-xs font-mono-tech text-signal">
                    <Sparkles className="w-4 h-4 animate-spin" /> Gemini AI is scanning the street photo...
                  </div>
                )}

                {aiNote && !aiBusy && (
                  <div className="mt-4">
                    <Alert variant="success">
                      <div className="font-semibold">
                        Gemini Auto-Selected: {aiPredictedCategory}{' '}
                        {aiConfidence ? `(${Math.round(aiConfidence * 100)}% confidence)` : ''}
                      </div>
                      <p className="mt-0.5">{aiNote}</p>
                    </Alert>
                  </div>
                )}

                {aiError && !aiBusy && (
                  <div className="mt-4">
                    <Alert variant="info">{aiError}</Alert>
                  </div>
                )}
              </Card>
            </div>

            <div className="lg:col-span-6">
              <Card className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-muted">
                    Civic Issue Category
                  </span>
                  <span className="font-mono-tech text-[10px] text-muted">
                    {aiPredictedCategory ? 'AI pre-selected · Tap any card to change' : 'Select manually or capture photo'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CATEGORIES.map((c) => {
                    const selected = category === c.id;
                    const isAiMatch = aiPredictedCategory === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                          selected
                            ? 'border-signal bg-signal/8 shadow-sm ring-1 ring-signal'
                            : 'border-ink/12 bg-white hover:border-ink/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-semibold text-sm text-ink">
                            <CategoryIcon category={c.id} className="w-4 h-4 text-signal" />
                            {c.id}
                          </span>
                          <span className="font-mono-tech text-[10px] text-muted">
                            {isAiMatch ? 'AI MATCH' : c.dept}
                          </span>
                        </div>
                        <p className="text-xs text-muted mt-1.5">{c.description}</p>
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>
          </div>

          {/* Smart Location Block: Auto-tracked for Camera OR Type-to-Recommend + Reveal Map for Upload */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-signal">
                  {photoSource === 'camera'
                    ? 'Auto-Tracked Live Camera Location'
                    : 'Street Address & Live Bengaluru Map'}
                </span>
                <p className="text-xs text-muted mt-0.5">
                  {photoSource === 'camera'
                    ? 'GPS coordinates and Bengaluru ward were captured automatically from your device.'
                    : 'Type a street, area, or landmark below — recommendations and the interactive map will appear automatically.'}
                </p>
              </div>
              <button
                type="button"
                onClick={detectCurrentGps}
                disabled={locBusy}
                className="btn-outline !py-2 !px-3.5"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {locBusy ? 'Locating...' : 'Use Current GPS'}
              </button>
            </div>

            <div className="relative">
              <Field label="Address / Landmark">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={address}
                      onFocus={() => {
                        if (recommendations.length > 0) setRecOpen(true);
                      }}
                      onChange={(e) => {
                        setUserTypedAddress(true);
                        setAddress(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleManualAddressLookup();
                        }
                      }}
                      placeholder="Start typing address (e.g. 100 Feet Road, Indiranagar)..."
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                    />
                  </div>
                  {address.trim().length >= 2 && (
                    <button
                      type="button"
                      onClick={handleManualAddressLookup}
                      disabled={locBusy}
                      className="btn-dark !py-2.5 !px-4 shrink-0"
                    >
                      Find
                    </button>
                  )}
                </div>
              </Field>

              {/* Autocomplete Recommendations Dropdown */}
              {recOpen && (recommendations.length > 0 || recLoading) && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-2xl bg-white border border-ink/15 shadow-2xl z-30 overflow-hidden divide-y divide-ink/10">
                  {recLoading && (
                    <div className="px-4 py-3 text-xs font-mono-tech text-muted">
                      Fetching Bengaluru location recommendations...
                    </div>
                  )}
                  {recommendations.map((rec, idx) => (
                    <button
                      key={`${rec.placeId || rec.description}-${idx}`}
                      type="button"
                      onClick={() => handleSelectRecommendation(rec)}
                      className="w-full text-left px-4 py-3 hover:bg-paper transition flex items-start gap-2.5 cursor-pointer"
                    >
                      <MapPin className="w-4 h-4 text-signal shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold text-ink">{rec.mainText}</div>
                        <div className="text-xs text-muted">{rec.secondaryText}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {ward && (
              <div className="px-4 py-2.5 rounded-xl bg-civic-green/10 border border-civic-green/25 text-xs font-semibold text-emerald-950 flex items-center justify-between gap-2">
                <span>
                  Matched Ward {ward.ward_no} · {ward.ward_name} ({ward.zone})
                </span>
                <span className="font-mono-tech text-[11px] text-muted">
                  {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
                </span>
              </div>
            )}

            {/* Map Appears Automatically on Camera Capture OR When User Types in Address Field */}
            {showInlineMap && (
              <div className="pt-2">
                <CivicMap
                  draggablePin={pin}
                  onPinChange={updateLocation}
                  showWards
                  highlightWardNo={ward?.ward_no || null}
                  center={pin}
                  zoom={15}
                  heightClass="h-[340px]"
                />
                <p className="font-mono-tech text-[10px] uppercase tracking-wider text-muted mt-2">
                  Click anywhere on the map or drag the red pin to fine-tune the exact spot
                </p>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-3">
              {showInlineMap && (
                <button type="button" onClick={() => setStep(3)} className="btn-primary">
                  Next: Details &amp; Submit →
                </button>
              )}
              {!showInlineMap && (
                <button type="button" onClick={() => setStep(2)} className="btn-primary">
                  Next: Pin Bengaluru Location →
                </button>
              )}
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <Card className="!p-4">
              <CivicMap
                draggablePin={pin}
                onPinChange={updateLocation}
                showWards
                highlightWardNo={ward?.ward_no || null}
                center={pin}
                zoom={14.5}
                heightClass="h-[460px]"
              />
            </Card>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <Card className="space-y-4">
              <button
                type="button"
                onClick={detectCurrentGps}
                disabled={locBusy}
                className="btn-dark w-full"
              >
                <LocateFixed className="w-4 h-4" />
                {locBusy ? 'Resolving Location...' : 'Detect My GPS Location'}
              </button>

              <Field label="Matched Bengaluru Ward">
                <div className="px-4 py-3 rounded-xl bg-ink/5 border border-ink/10 text-sm font-semibold">
                  {ward ? `Ward ${ward.ward_no} · ${ward.ward_name} (${ward.zone})` : 'Tap map or GPS to resolve ward'}
                </div>
              </Field>

              <Field label="Street Address / Landmark">
                <textarea
                  rows={3}
                  value={address}
                  onChange={(e) => {
                    setUserTypedAddress(true);
                    setAddress(e.target.value);
                  }}
                  placeholder="Enter street address or landmark..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </Field>

              <div className="font-mono-tech text-[11px] text-muted">
                Lat: {pin.lat.toFixed(5)} · Lng: {pin.lng.toFixed(5)}
              </div>

              <div className="flex gap-2.5 pt-2">
                <button type="button" onClick={() => setStep(1)} className="btn-outline">
                  ← Back
                </button>
                <button type="button" onClick={() => setStep(3)} className="btn-primary flex-1">
                  Next: Details →
                </button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="max-w-2xl">
          <Card>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-ink/10 font-mono-tech text-xs">
                <span className="px-3 py-1 rounded-full bg-signal text-white">{category}</span>
                <span className="px-3 py-1 rounded-full bg-ink/8 text-ink">
                  {ward ? `Ward ${ward.ward_no} (${ward.ward_name})` : 'Bengaluru Pin'}
                </span>
              </div>

              <Field label="Short Issue Title" hint="Clear 5-10 word summary">
                <input
                  type="text"
                  required
                  minLength={4}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Deep road pothole outside Indiranagar Metro pillar"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </Field>

              <Field label="Detailed Field Description">
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe severity, traffic impact, nearest shop or signal pole number..."
                  className="w-full px-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                />
              </Field>

              <Field label="Contact Phone Number" hint="For field crew coordination if needed">
                <div className="relative">
                  <Phone className="w-4 h-4 text-muted absolute left-3.5 top-3.5" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 12345"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-ink/15 text-sm"
                  />
                </div>
              </Field>

              <div className="flex flex-wrap gap-3 pt-2">
                <button type="button" onClick={() => setStep(2)} className="btn-outline">
                  ← Adjust Map Pin
                </button>
                <button type="submit" disabled={submitting} className="btn-primary flex-1">
                  <Check className="w-4 h-4" />
                  {submitting ? 'Submitting Civic Report...' : 'Submit & Route Complaint'}
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </Page>
  );
}
