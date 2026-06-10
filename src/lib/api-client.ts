const DEFAULT_DEV_API_BASE = "http://127.0.0.1:8787";

export function apiUrl(path: string): string {
  const base =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.NODE_ENV === "development" ? DEFAULT_DEV_API_BASE : "https://180dc.shop");
  return `${base}${path}`;
}

export interface User {
  email: string;
  name: string;
  roleId: string;
  roleName: string;
  powerLevel: number;
  departmentId: string | null;
}

export async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const token = typeof window !== "undefined" ? sessionStorage.getItem("authToken") : null;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(apiUrl(path), { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `API error ${res.status}`);
  }
  return res.json();
}
