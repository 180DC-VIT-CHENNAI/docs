import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  // In production: SELECT * FROM users ORDER BY name
  return NextResponse.json({ users: [] });
}
