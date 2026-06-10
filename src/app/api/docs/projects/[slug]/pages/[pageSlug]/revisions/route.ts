import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; pageSlug: string }> }
) {
  const { slug, pageSlug } = await params;

  // In production: SELECT * FROM doc_revisions WHERE page_id = (SELECT id FROM doc_pages WHERE slug = ?) ORDER BY edited_at DESC LIMIT 50
  return NextResponse.json({ revisions: [] });
}
