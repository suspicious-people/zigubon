import { useEffect, useState } from "react";

import { getIssueDetail } from "@/features/issue/service";
import { IssueDetail } from "@/features/issue/types";

export function useIssueDetail(issueId: string) {
  const [issue, setIssue] = useState<IssueDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!issueId) return;

    let mounted = true;
    setLoading(true);
    getIssueDetail(issueId)
      .then((data) => {
        if (!mounted) return;
        setIssue(data);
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
  }, [issueId]);

  return { issue, loading, error };
}
