"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, FileCode2, RefreshCw, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/action/button";
import { Chip } from "@/components/ui/action/chip";
import { Card, CardContent } from "@/components/ui/display/card";
import { Tag } from "@/components/ui/display/tag";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/form/select";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";

// ── 클러스터링 리포트 타입 ─────────────────────────────────────────────────────
type ClusteringReportFile = {
  kind: "analysis" | "dendrogram" | string;
  name: string;
  size_bytes: number;
  updated_at: string;
};

type ClusteringReportRun = {
  files: ClusteringReportFile[];
  name: string;
  updated_at: string;
};

type ClusteringReportRunsResponse = {
  runs: ClusteringReportRun[];
};

// ── 모니터 리포트 타입 ────────────────────────────────────────────────────────
type MonitorReportFile = {
  country: string;
  name: string;
  size_bytes: number;
  updated_at: string;
};

type MonitorReportsResponse = {
  files: MonitorReportFile[];
};

// ── 상수 ──────────────────────────────────────────────────────────────────────
const REPORTS_ENDPOINT = "/api/bff/admin/clustering-reports";
const MONITOR_ENDPOINT = "/api/bff/admin/clustering-reports/monitor";

type ActiveTab = "reports" | "monitor";

// ── 유틸 ──────────────────────────────────────────────────────────────────────
function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function buildReportUrl(runName: string, fileName: string) {
  return `${REPORTS_ENDPOINT}/${encodeURIComponent(runName)}/${encodeURIComponent(fileName)}`;
}

function buildMonitorUrl(fileName: string) {
  return `${MONITOR_ENDPOINT}/${encodeURIComponent(fileName)}`;
}

// ── HTML 뷰어 (공통) ─────────────────────────────────────────────────────────
function HtmlViewer({
  url,
  label,
  updatedAt,
}: {
  url: string;
  label: string;
  updatedAt: string;
}) {
  const [html, setHtml] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!url) {
      setHtml("");
      setErrorMessage(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setErrorMessage(null);

    fetch(url, { cache: "no-store", credentials: "include", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTML 리포트 조회 실패 (${res.status})`);
        return res.text();
      })
      .then(setHtml)
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setHtml("");
        setErrorMessage(err instanceof Error ? err.message : "HTML 리포트를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [url]);

  if (!url) {
    return (
      <div className="flex h-[640px] items-center justify-center px-4 text-sm text-muted-foreground">
        선택할 리포트가 없습니다.
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{formatDate(updatedAt)}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" />새 탭
          </a>
        </Button>
      </div>
      {isLoading ? (
        <div className="flex h-[720px] items-center justify-center px-4 text-sm text-muted-foreground">
          HTML 리포트를 불러오는 중입니다.
        </div>
      ) : errorMessage ? (
        <div className="flex h-[720px] items-center justify-center px-4 text-sm text-destructive">
          {errorMessage}
        </div>
      ) : (
        <iframe
          title="클러스터링 HTML 리포트"
          srcDoc={html}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          className="h-[720px] w-full bg-white"
        />
      )}
    </>
  );
}

// ── 클러스터링 리포트 탭 ──────────────────────────────────────────────────────
function ClusteringReportsTab({ userRole }: { userRole: string | null }) {
  const [runs, setRuns] = useState<ClusteringReportRun[]>([]);
  const [selectedRunName, setSelectedRunName] = useState<string>("");
  const [selectedFileName, setSelectedFileName] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedRun = useMemo(
    () => runs.find((run) => run.name === selectedRunName) ?? null,
    [runs, selectedRunName],
  );

  const selectedFile = useMemo(
    () => selectedRun?.files.find((file) => file.name === selectedFileName) ?? null,
    [selectedFileName, selectedRun],
  );

  const selectedReportUrl =
    selectedRun && selectedFile ? buildReportUrl(selectedRun.name, selectedFile.name) : "";

  const loadReports = useCallback(async () => {
    if (userRole !== "ADMIN") return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch(REPORTS_ENDPOINT, { cache: "no-store", credentials: "include" });
      if (!response.ok) throw new Error(`리포트 조회 실패 (${response.status})`);
      const payload = (await response.json()) as ClusteringReportRunsResponse;
      const nextRuns = Array.isArray(payload.runs) ? payload.runs : [];
      setRuns(nextRuns);
      const nextRun = nextRuns[0] ?? null;
      setSelectedRunName(nextRun?.name ?? "");
      setSelectedFileName(nextRun?.files[0]?.name ?? "");
    } catch (error) {
      setRuns([]);
      setSelectedRunName("");
      setSelectedFileName("");
      setErrorMessage(error instanceof Error ? error.message : "리포트 목록을 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, [userRole]);

  useEffect(() => { void loadReports(); }, [loadReports]);

  useEffect(() => {
    if (!selectedRun) { setSelectedFileName(""); return; }
    if (!selectedRun.files.some((f) => f.name === selectedFileName)) {
      setSelectedFileName(selectedRun.files[0]?.name ?? "");
    }
  }, [selectedFileName, selectedRun]);

  return (
    <div className="space-y-4">
      <Card className="bg-card/40">
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <Chip size="sm">수집</Chip>
              <Chip size="sm">클러스터링</Chip>
              <Chip size="sm">요약</Chip>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadReports()} disabled={isLoading}>
              <RefreshCw className={cn("size-4", isLoading && "animate-spin")} />
              새로고침
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <Select value={selectedRunName} onValueChange={setSelectedRunName}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="리포트 실행 없음" />
              </SelectTrigger>
              <SelectContent>
                {runs.map((run) => (
                  <SelectItem key={run.name} value={run.name}>{run.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedFileName} onValueChange={setSelectedFileName} disabled={!selectedRun}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="HTML 파일 없음" />
              </SelectTrigger>
              <SelectContent>
                {selectedRun?.files.map((file) => (
                  <SelectItem key={file.name} value={file.name}>{file.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {errorMessage && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorMessage}
            </p>
          )}
          {!isLoading && runs.length === 0 && !errorMessage && (
            <p className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-muted-foreground">
              생성된 클러스터링 리포트가 없습니다.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-lg border border-white/10 bg-card/35 p-3 [contain:layout_paint]">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
            <FileCode2 className="size-4" />
            HTML 리포트
          </div>
          <div className="space-y-2">
            {selectedRun?.files.map((file) => (
              <button
                key={file.name}
                type="button"
                onClick={() => setSelectedFileName(file.name)}
                className={cn(
                  "w-full rounded-md border px-3 py-2 text-left text-sm transition-colors",
                  file.name === selectedFileName
                    ? "border-primary/50 bg-primary/15 text-foreground"
                    : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground",
                )}
              >
                <span className="block truncate font-medium">{file.name}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs opacity-80">
                  <Tag variant="outline">{file.kind === "dendrogram" ? "덴드로그램" : "분석"}</Tag>
                  {formatBytes(file.size_bytes)}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="min-h-[640px] overflow-hidden rounded-lg border border-white/10 bg-background/50 [contain:layout_paint]">
          <HtmlViewer
            url={selectedReportUrl}
            label={selectedFile?.name ?? ""}
            updatedAt={selectedRun?.updated_at ?? ""}
          />
        </section>
      </div>
    </div>
  );
}

// ── 모니터 탭 ─────────────────────────────────────────────────────────────────
function MonitorTab({ userRole }: { userRole: string | null }) {
  const [files, setFiles] = useState<MonitorReportFile[]>([]);
  const [selectedFileName, setSelectedFileName] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedFile = useMemo(
    () => files.find((f) => f.name === selectedFileName) ?? null,
    [files, selectedFileName],
  );

  const loadMonitor = useCallback(async () => {
    if (userRole !== "ADMIN") return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch(MONITOR_ENDPOINT, { cache: "no-store", credentials: "include" });
      if (!response.ok) throw new Error(`모니터 조회 실패 (${response.status})`);
      const payload = (await response.json()) as MonitorReportsResponse;
      const nextFiles = Array.isArray(payload.files) ? payload.files : [];
      setFiles(nextFiles);
      setSelectedFileName(nextFiles[0]?.name ?? "");
    } catch (error) {
      setFiles([]);
      setSelectedFileName("");
      setErrorMessage(error instanceof Error ? error.message : "모니터 목록을 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }, [userRole]);

  useEffect(() => { void loadMonitor(); }, [loadMonitor]);

  return (
    <div className="space-y-4">
      <Card className="bg-card/40">
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              국가별 HOT SCORE 변화 히스토리. 파이프라인 실행마다 자동 누적됩니다.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadMonitor()} disabled={isLoading}>
              <RefreshCw className={cn("size-4", isLoading && "animate-spin")} />
              새로고침
            </Button>
          </div>

          {errorMessage && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorMessage}
            </p>
          )}
          {!isLoading && files.length === 0 && !errorMessage && (
            <p className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-muted-foreground">
              생성된 모니터 리포트가 없습니다.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-lg border border-white/10 bg-card/35 p-3 [contain:layout_paint]">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
            <FileCode2 className="size-4" />
            국가별 모니터
          </div>
          <div className="space-y-2">
            {files.map((file) => (
              <button
                key={file.name}
                type="button"
                onClick={() => setSelectedFileName(file.name)}
                className={cn(
                  "w-full rounded-md border px-3 py-2 text-left text-sm transition-colors",
                  file.name === selectedFileName
                    ? "border-primary/50 bg-primary/15 text-foreground"
                    : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground",
                )}
              >
                <span className="block truncate font-medium">{file.country}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs opacity-80">
                  <Tag variant="outline">모니터</Tag>
                  {formatBytes(file.size_bytes)} · {formatDate(file.updated_at)}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="min-h-[640px] overflow-hidden rounded-lg border border-white/10 bg-background/50 [contain:layout_paint]">
          <HtmlViewer
            url={selectedFile ? buildMonitorUrl(selectedFile.name) : ""}
            label={selectedFile ? `${selectedFile.country} HOT SCORE 히스토리` : ""}
            updatedAt={selectedFile?.updated_at ?? ""}
          />
        </section>
      </div>
    </div>
  );
}

// ── 메인 컴포넌트 ─────────────────────────────────────────────────────────────
export function AdminClusteringReportsPanel() {
  const userRole = useAuthStore((state) => state.userRole);
  const [activeTab, setActiveTab] = useState<ActiveTab>("reports");

  if (userRole === null) {
    return (
      <Card className="bg-card/40">
        <CardContent className="py-8 text-sm text-muted-foreground">
          관리자 권한을 확인하는 중입니다.
        </CardContent>
      </Card>
    );
  }

  if (userRole !== "ADMIN") {
    return (
      <Card className="bg-card/40">
        <CardContent className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
          <ShieldAlert className="size-5 text-amber-300" />
          ADMIN 권한이 필요한 화면입니다.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-lg border border-white/10 bg-card/40 p-1 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("reports")}
          className={cn(
            "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
            activeTab === "reports"
              ? "bg-primary/20 text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          클러스터링 리포트
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("monitor")}
          className={cn(
            "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
            activeTab === "monitor"
              ? "bg-primary/20 text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          🌡️ HOT SCORE 모니터
        </button>
      </div>

      {activeTab === "reports" && <ClusteringReportsTab userRole={userRole} />}
      {activeTab === "monitor" && <MonitorTab userRole={userRole} />}
    </div>
  );
}
