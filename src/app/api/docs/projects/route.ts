import { NextRequest, NextResponse } from "next/server";

// Access: powerLevel >= 10 (any member can create projects)

export async function GET(request: NextRequest) {
  // In production: validate Bearer token, check powerLevel >= 10
  // SELECT * FROM doc_projects WHERE is_published = 1 ORDER BY updated_at DESC
  return NextResponse.json({ projects: [] });
}

export async function POST(request: NextRequest) {
  // In production: validate Bearer token, check powerLevel >= 10
  const body = await request.json();
  // INSERT INTO doc_projects (id, slug, title, description, icon, created_by) VALUES (...)
  return NextResponse.json({ success: true, project: { id: "new-id", ...body } });
}
