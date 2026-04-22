import { useEffect, useState } from "react";

import { getCountryDetail } from "@/features/country/service";
import { CountryDetail } from "@/features/country/types";

export function useCountryDetail(countryCode: string) {
  const [country, setCountry] = useState<CountryDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!countryCode) return;

    let mounted = true;
    setLoading(true);
    getCountryDetail(countryCode)
      .then((data) => {
        if (!mounted) return;
        setCountry(data);
        setError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Unknown error");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [countryCode]);

  return { country, loading, error };
}
