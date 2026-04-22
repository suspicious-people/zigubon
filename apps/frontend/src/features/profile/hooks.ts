import { useEffect, useState } from "react";
import { getProfileSummary } from "@/features/profile/service";
import type { ProfileSummary } from "@/features/profile/types";

export function useProfileSummary() {
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    getProfileSummary()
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
