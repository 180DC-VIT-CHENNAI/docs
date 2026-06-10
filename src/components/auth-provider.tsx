"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiFetch, type User } from "@/lib/api-client";

interface AuthContextType {
  token: string | null;
  user: User | null;
  isLoading: boolean;
  login: (token: string) => Promise<void>;
  logout: () => void;
  hasAccess: (minPower: number) => boolean;
}

const AuthContext = createContext<AuthContextType>({
  token: null,
  user: null,
  isLoading: true,
  login: async () => {},
  logout: () => {},
  hasAccess: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const validateToken = useCallback(async (tok: string) => {
    try {
      const data = await apiFetch("/api/auth/session", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (data.success && data.user) {
        setUser(data.user);
        setToken(tok);
      } else {
        sessionStorage.removeItem("authToken");
        sessionStorage.removeItem("authUser");
        setToken(null);
        setUser(null);
      }
    } catch {
      sessionStorage.removeItem("authToken");
      sessionStorage.removeItem("authUser");
      setToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const savedToken = sessionStorage.getItem("authToken");
    const savedUser = sessionStorage.getItem("authUser");
    if (savedToken && savedUser) {
      setToken(savedToken);
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        sessionStorage.removeItem("authUser");
      }
      validateToken(savedToken).finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, [validateToken]);

  const login = async (tok: string) => {
    const data = await apiFetch("/api/auth/session", {
      headers: { Authorization: `Bearer ${tok}` },
    });
    if (data.success && data.user) {
      setToken(tok);
      setUser(data.user);
      sessionStorage.setItem("authToken", tok);
      sessionStorage.setItem("authUser", JSON.stringify(data.user));
    } else {
      throw new Error(data.error || "Invalid token");
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    sessionStorage.removeItem("authToken");
    sessionStorage.removeItem("authUser");
  };

  const hasAccess = (minPower: number) => {
    return (user?.powerLevel ?? 0) >= minPower;
  };

  return (
    <AuthContext.Provider value={{ token, user, isLoading, login, logout, hasAccess }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
