import type { NextRequest } from "next/server";
import { forwardEvidenceProxyRequest } from "@/lib/proxy/evidence-proxy";

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
): Promise<Response> {
  const { slug } = await context.params;
  return forwardEvidenceProxyRequest({
    method: request.method,
    slugSegments: slug ?? [],
    rawPathname: request.nextUrl.pathname,
    rawSearch: request.nextUrl.search,
    request,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
): Promise<Response> {
  return handleProxy(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
): Promise<Response> {
  return handleProxy(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
): Promise<Response> {
  return handleProxy(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
): Promise<Response> {
  return handleProxy(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
): Promise<Response> {
  return handleProxy(request, context);
}
