import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { api, ApiError, UNAUTHORIZED } from "../services/api";
import { User } from "../types";

interface Auth {
  user: User | null;
  checking: boolean;
  error: string;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Context = createContext<Auth | null>(null);
export const useAuth = () => useContext(Context)!;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  const refresh = async () => {
    try {
      setUser(await api.get<User>("/api/auth/me"));
      setError("");
    } catch (e) {
      setUser(null);
      setError((e as ApiError).status === 401 ? "" : (e as Error).message);
    } finally { setChecking(false); }
  };

  useEffect(() => {
    void refresh();
    const expired = () => setUser(null);
    window.addEventListener(UNAUTHORIZED, expired);
    return () => window.removeEventListener(UNAUTHORIZED, expired);
  }, []);

  const login = async (username: string, password: string) => {
    setUser(await api.post<User>("/api/auth/login", { username, password }));
    setError("");
  };
  const logout = async () => { await api.post("/api/auth/logout"); setUser(null); };

  return <Context.Provider value={{ user, checking, error, login, logout, refresh }}>{children}</Context.Provider>;
}
