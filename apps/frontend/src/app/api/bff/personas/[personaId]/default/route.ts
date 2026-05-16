import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

type PersonaDefaultRouteContext = {
  params: Promise<{
    personaId: string;
  }>;
};

export async function PATCH(
  request: NextRequest,
  { params }: PersonaDefaultRouteContext,
) {
  const { personaId } = await params;
  return proxyToBackend(request, `/api/personas/${personaId}/default`);
}
