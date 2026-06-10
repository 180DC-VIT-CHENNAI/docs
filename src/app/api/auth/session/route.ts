import { NextRequest, NextResponse } from "next/server";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://180dc.shop";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token } = body;

    if (!token) {
      return NextResponse.json({ error: "Token is required" }, { status: 400 });
    }

    const res = await fetch(`${API_BASE}/api/dev-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      return NextResponse.json({ error: data.error || "Invalid token" }, { status: res.status });
    }

    return NextResponse.json({
      success: true,
      user: {
        email: data.email,
        name: data.name,
        roleId: data.roleId,
        roleName: data.roleName,
        powerLevel: data.powerLevel,
        departmentId: data.departmentId || null,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Auth failed" }, { status: 500 });
  }
}
