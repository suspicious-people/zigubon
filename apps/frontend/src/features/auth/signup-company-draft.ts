import { requestBff, requestBackend } from "@/lib/api-client";
import { USE_BFF_PROXY } from "@/lib/constants";
import type { ApiResponse } from "@/types/api";

export type CompanyContextDraftRequest = {
  companyName: string;
};

export type CompanyContextDraftResponse = {
  companyName: string;
  suggestedPersonaName: string;
  companyContext: string;
  extractedContext: {
    industries: string[];
    businessModel: string[];
    customers: string[];
    sensitiveIssues: string[];
    businessRisks: string[];
    opportunities: string[];
  };
  sources: {
    title: string;
    url: string;
    sourceType: string;
  }[];
  warnings: string[];
};

type CompanyDraftCacheScope = "signup" | "persona";

type CompanyDraftCacheOptions = {
  forceRefresh?: boolean;
};

type CachedCompanyDraft = {
  data: CompanyContextDraftResponse;
  storedAt: number;
};

const COMPANY_DRAFT_CACHE_PREFIX = "earth:company-context-draft:v1";
const COMPANY_DRAFT_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const memoryCompanyDraftCache = new Map<string, CachedCompanyDraft>();
const inFlightCompanyDraftRequests = new Map<
  string,
  Promise<CompanyContextDraftResponse>
>();

function normalizeCompanyDraftCacheName(companyName: string) {
  return companyName.trim().replace(/\s+/g, " ").toLowerCase();
}

function getCompanyDraftCacheKey(
  scope: CompanyDraftCacheScope,
  companyName: string,
) {
  return `${COMPANY_DRAFT_CACHE_PREFIX}:${scope}:${encodeURIComponent(
    normalizeCompanyDraftCacheName(companyName),
  )}`;
}

function isFreshCompanyDraftCache(cached: CachedCompanyDraft) {
  return Date.now() - cached.storedAt < COMPANY_DRAFT_CACHE_TTL_MS;
}

function readStoredCompanyDraftCache(key: string) {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;

    const cached = JSON.parse(raw) as CachedCompanyDraft;
    if (!cached?.data || typeof cached.storedAt !== "number") {
      window.localStorage.removeItem(key);
      return null;
    }

    if (!isFreshCompanyDraftCache(cached)) {
      window.localStorage.removeItem(key);
      return null;
    }

    memoryCompanyDraftCache.set(key, cached);
    return cached.data;
  } catch {
    window.localStorage.removeItem(key);
    return null;
  }
}

function readCompanyDraftCache(key: string) {
  const memoryCache = memoryCompanyDraftCache.get(key);
  if (memoryCache && isFreshCompanyDraftCache(memoryCache)) {
    return memoryCache.data;
  }

  if (memoryCache) {
    memoryCompanyDraftCache.delete(key);
  }

  return readStoredCompanyDraftCache(key);
}

function writeCompanyDraftCache(
  key: string,
  data: CompanyContextDraftResponse,
) {
  const cached = { data, storedAt: Date.now() };
  memoryCompanyDraftCache.set(key, cached);

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(cached));
  } catch {
    // 캐시 저장 실패는 초안 생성 흐름을 막지 않습니다.
  }
}

async function unwrapCompanyDraft(
  request: Promise<ApiResponse<CompanyContextDraftResponse>>,
) {
  const response = await request;

  if (!response.success || !response.data) {
    throw new Error(
      response.error?.message ?? "기업 페르소나 초안을 생성하지 못했습니다.",
    );
  }

  return response.data;
}

function requestCompanyDraftWithCache(
  scope: CompanyDraftCacheScope,
  payload: CompanyContextDraftRequest,
  request: () => Promise<CompanyContextDraftResponse>,
  options: CompanyDraftCacheOptions = {},
) {
  const cacheKey = getCompanyDraftCacheKey(scope, payload.companyName);

  if (!options.forceRefresh) {
    const cached = readCompanyDraftCache(cacheKey);
    if (cached) {
      return Promise.resolve(cached);
    }

    const inFlight = inFlightCompanyDraftRequests.get(cacheKey);
    if (inFlight) {
      return inFlight;
    }
  }

  const draftRequest = request().then((draft) => {
    writeCompanyDraftCache(cacheKey, draft);
    return draft;
  });

  inFlightCompanyDraftRequests.set(cacheKey, draftRequest);
  draftRequest.finally(() => {
    if (inFlightCompanyDraftRequests.get(cacheKey) === draftRequest) {
      inFlightCompanyDraftRequests.delete(cacheKey);
    }
  });

  return draftRequest;
}

export function createSignupCompanyContextDraft(
  payload: CompanyContextDraftRequest,
  options?: CompanyDraftCacheOptions,
) {
  return requestCompanyDraftWithCache(
    "signup",
    payload,
    () =>
      unwrapCompanyDraft(
        USE_BFF_PROXY
          ? requestBff<ApiResponse<CompanyContextDraftResponse>>(
              "/auth/signup/company-context/draft",
              {
                method: "POST",
                body: JSON.stringify(payload),
              },
            )
          : requestBackend<ApiResponse<CompanyContextDraftResponse>>(
              "/api/auth/signup/company-context/draft",
              {
                method: "POST",
                body: JSON.stringify(payload),
              },
            ),
      ),
    options,
  );
}

export function createCompanyContextDraft(
  payload: CompanyContextDraftRequest,
  options?: CompanyDraftCacheOptions,
) {
  return requestCompanyDraftWithCache(
    "persona",
    payload,
    () =>
      unwrapCompanyDraft(
        USE_BFF_PROXY
          ? requestBff<ApiResponse<CompanyContextDraftResponse>>(
              "/personas/company-context/draft",
              {
                method: "POST",
                body: JSON.stringify(payload),
              },
            )
          : requestBackend<ApiResponse<CompanyContextDraftResponse>>(
              "/api/personas/company-context/draft",
              {
                method: "POST",
                body: JSON.stringify(payload),
              },
            ),
      ),
    options,
  );
}
