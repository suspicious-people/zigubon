import { NextRequest, NextResponse } from "next/server";
import { mapFrontendApiPathToBackend } from "@/lib/backend-path";

const BACKEND_API_PREFIX =
  process.env.BFF_TARGET_API_PREFIX ??
  process.env.NEXT_PUBLIC_BACKEND_API_PREFIX ??
  "/api";

type RouteContext = {
  params: Promise<{
    provider: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { provider } = await context.params;

  if (provider !== "google" && provider !== "kakao" && provider !== "naver") {
    return NextResponse.json(
      { message: "Unsupported social provider." },
      { status: 404 },
    );
  }

  const backendPath = mapFrontendApiPathToBackend(
    `/api/auth/social/${provider}/start`,
    BACKEND_API_PREFIX,
  );

  return new NextResponse(null, {
    status: 307,
    headers: {
      location: `${backendPath}${request.nextUrl.search}`,
    },
  });
}
