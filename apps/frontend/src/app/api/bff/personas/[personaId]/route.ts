import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/bff-proxy";

type PersonaRouteContext = {
  params: Promise<{
    personaId: string;
  }>;
};

export async function PATCH(
  request: NextRequest,
  { params }: PersonaRouteContext,
) {
  const { personaId } = await params;
  return proxyToBackend(request, `/api/personas/${personaId}`);
}

export async function DELETE(
  request: NextRequest,
  { params }: PersonaRouteContext,
) {
  const { personaId } = await params;
  return proxyToBackend(request, `/api/personas/${personaId}`);
}
