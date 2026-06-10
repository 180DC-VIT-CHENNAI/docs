import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  // In production: SELECT * FROM doc_pages WHERE project_id = (SELECT id FROM doc_projects WHERE slug = ?) ORDER BY page_order
  return NextResponse.json({ pages: [] });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const body = await request.json();

  // In production: INSERT INTO doc_pages (id, slug, project_id, title, description, content, created_by) VALUES (...)
  return NextResponse.json({
    success: true,
    page: { id: "new-page-id", projectSlug: slug, ...body },
  });
}
