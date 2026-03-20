// ---------------------------------------------------------------------------
// useCountryFeatures — hook to load and cache country GeoJSON features
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import { type CountryFeature, fetchCountryFeatures, getCachedFeatures } from '../lib/countryGeo';

export function useCountryFeatures(): CountryFeature[] {
  const [features, setFeatures] = useState<CountryFeature[]>(() => getCachedFeatures() ?? []);

  useEffect(() => {
    // If already cached, the initial state handles it
    if (getCachedFeatures()) return;

    let cancelled = false;
    void fetchCountryFeatures().then((f) => {
      if (!cancelled) setFeatures(f);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return features;
}
