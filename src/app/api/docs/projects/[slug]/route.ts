import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  // In production: SELECT * FROM doc_projects WHERE slug = ?
  // + SELECT * FROM doc_pages WHERE project_id = ? ORDER BY page_order
  return NextResponse.json({
    success: true,
    project: null,
    pages: [],
  });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const body = await request.json();

  // In production: UPDATE doc_projects SET title = ?, description = ?, ... WHERE slug = ?
  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  // In production: DELETE FROM doc_projects WHERE slug = ?
  return NextResponse.json({ success: true });
}
