import { useEffect, useState } from 'react';
import { api, subscribeEvents, type OverviewData } from '../lib/api.ts';

export function useOverview() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .getOverview()
        .then((res) => {
          if (active) setData(res);
        })
        .catch(() => {
          // retain previous data
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    load();
    const unsub = subscribeEvents(() => load());
    return () => {
      active = false;
      unsub();
    };
  }, []);

  return { data, loading };
}
