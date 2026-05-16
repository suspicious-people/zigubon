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

export function createSignupCompanyContextDraft(
  payload: CompanyContextDraftRequest,
) {
  return unwrapCompanyDraft(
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
  );
}

export function createCompanyContextDraft(payload: CompanyContextDraftRequest) {
  return unwrapCompanyDraft(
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
  );
}
