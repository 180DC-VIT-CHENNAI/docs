import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; pageSlug: string }> }
) {
  const { slug, pageSlug } = await params;

  // In production:
  // SELECT * FROM doc_pages WHERE slug = ? AND project_id = (SELECT id FROM doc_projects WHERE slug = ?)
  return NextResponse.json({
    success: true,
    page: null,
  });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; pageSlug: string }> }
) {
  const { slug, pageSlug } = await params;
  const body = await request.json();

  // In production:
  // 1. INSERT INTO doc_revisions (page_id, content, edited_by) SELECT id, content, ? FROM doc_pages WHERE slug = ?
  // 2. UPDATE doc_pages SET content = ?, updated_at = datetime('now') WHERE slug = ?
  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; pageSlug: string }> }
) {
  const { slug, pageSlug } = await params;

  // In production: DELETE FROM doc_pages WHERE slug = ? AND project_id = (SELECT id FROM doc_projects WHERE slug = ?)
  return NextResponse.json({ success: true });
}
