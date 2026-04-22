import { useEffect, useState } from "react";

import { getGlobePoints } from "@/features/globe/service";
import { GlobeCountryPoint } from "@/features/globe/types";

export function useGlobePoints() {
  const [points, setPoints] = useState<GlobeCountryPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getGlobePoints()
      .then((data) => {
        if (!mounted) return;
        setPoints(data);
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
  }, []);

  return { points, loading, error };
}
