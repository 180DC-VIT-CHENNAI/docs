import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get("q") || "";

  if (query.length < 2) {
    return NextResponse.json({ results: [] });
  }

  // In production, this would search D1. For now, return empty.
  // The actual search implementation will query the doc_projects and doc_pages tables.
  return NextResponse.json({ results: [] });
}
