import { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/bff-proxy";

type RouteContext = {
  params: Promise<{
    articleId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { articleId } = await context.params;
  return proxyToBackend(
    request,
    `/api/ai/articles/${articleId}/title-translation/request`,
  );
}
