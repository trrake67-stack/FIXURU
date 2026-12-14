import { useEffect, useState } from 'react';
import { api, subscribeEvents, type MapMarkerItem } from '../../lib/api.ts';
import { CATEGORIES, DEPARTMENTS, STATUS_META } from '../../lib/civic.ts';
import { CivicMap } from './CivicMap.tsx';

export function LiveMap({ initialWard = '' }: { initialWard?: string }) {
  const [markers, setMarkers] = useState<MapMarkerItem[]>([]);
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [department, setDepartment] = useState('');
  const [ward, setWard] = useState(initialWard);

  useEffect(() => {
    setWard(initialWard);
  }, [initialWard]);

  useEffect(() => {
    const load = () => {
      api
        .getMapComplaints({ status, category, department, ward })
        .then((res) => setMarkers(res.markers))
        .catch(() => {});
    };
    load();
    return subscribeEvents(() => load());
  }, [status, category, department, ward]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id}
            </option>
          ))}
        </select>

        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
        >
          <option value="">All Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.id}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={ward}
          onChange={(e) => setWard(e.target.value)}
          placeholder="Ward # (e.g. 82)"
          className="px-3 py-2.5 rounded-xl bg-white border border-ink/15 text-xs font-mono-tech"
        />

        <button
          type="button"
          onClick={() => {
            setStatus('');
            setCategory('');
            setDepartment('');
            setWard('');
          }}
          className="btn-outline !py-2 !px-3"
        >
          Reset ({markers.length} pins)
        </button>
      </div>

      <CivicMap
        markers={markers}
        showWards
        highlightWardNo={ward || null}
        onWardClick={(wNo) => setWard(wNo)}
        heightClass="h-[460px]"
      />
    </div>
  );
}
