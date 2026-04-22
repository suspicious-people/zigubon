import { useEffect, useState } from "react";

import { getMe } from "@/features/auth/service";
import { AuthMe } from "@/features/auth/types";

export function useMe() {
  const [me, setMe] = useState<AuthMe | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getMe()
      .then((data) => {
        if (!mounted) return;
        setMe(data);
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

  return { me, loading, error };
}
