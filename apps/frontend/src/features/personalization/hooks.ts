import { useEffect, useState } from "react";

import { getProfile } from "@/features/personalization/service";
import { PersonalizationProfile } from "@/features/personalization/types";

export function usePersonalizationProfile() {
  const [profile, setProfile] = useState<PersonalizationProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    getProfile()
      .then((data) => {
        if (!mounted) return;
        setProfile(data);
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

  return { profile, loading, error };
}
