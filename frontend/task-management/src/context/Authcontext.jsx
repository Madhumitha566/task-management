/* import { createContext, useContext, useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api/auth";
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const authFetch = async (path, options = {}) => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Request failed.");
    return data;
  };

  useEffect(() => {
    let active = true;
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const data = await authFetch("/verify");
        if (active) setUser(data.user);
      } catch {
        localStorage.removeItem("token");
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  const saveSession = (data) => {
    localStorage.setItem("token", data.token);
    setToken(data.token);
    setUser(data.user);
  };

  const login = async (email, password, isAdmin = false) => {
    const endpoint = isAdmin ? "/admin/login" : "/login";
    const data = await authFetch(endpoint, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    saveSession(data);
    return data.user;
  };

  const signup = async ({ name, email, password, role }) => {
    const data = await authFetch("/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, role }),
    });
    saveSession(data);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ token, user, loading, authFetch, login, signup, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext); */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { API_URL, parseJson } from "../hooks/projectApi.js";

const AUTH_BASE = `${API_URL}/api/auth`;
const AuthContext = createContext(null);

const cleanToken = (raw) => {
  if (!raw) return "";
  const trimmed = String(raw).trim().replace(/^"+|"+$/g, "");
  if (!trimmed || trimmed === "undefined" || trimmed === "null") return "";
  return trimmed.startsWith("Bearer ") ? trimmed.slice(7).trim() : trimmed;
};

const readStoredToken = () => {
  const candidates = [
    localStorage.getItem("token"),
    localStorage.getItem("accessToken"),
    sessionStorage.getItem("token"),
    sessionStorage.getItem("accessToken"),
  ];
  for (const raw of candidates) {
    const token = cleanToken(raw);
    if (token) return token;
  }
  return "";
};

const readStoredUser = () => {
  for (const storage of [localStorage, sessionStorage]) {
    try {
      const raw = storage.getItem("user");
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Ignore malformed JSON
    }
  }
  return null;
};

const clearStoredTokens = () => {
  for (const key of ["token", "accessToken", "user"]) {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
};

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => readStoredToken());
  const [user, setUser] = useState(() => readStoredUser());
  const [loading, setLoading] = useState(() => Boolean(readStoredToken()));
  const sessionSeqRef = useRef(0);

  const logout = useCallback(() => {
    sessionSeqRef.current += 1;
    clearStoredTokens();
    setToken("");
    setUser(null);
    setLoading(false);
  }, []);

  const authFetch = useCallback(
    async (path, options = {}, overrideToken) => {
      const activeToken = cleanToken(overrideToken ?? token ?? readStoredToken());
      const normalizedPath = path.startsWith("/") ? path : `/${path}`;
      const url = `${AUTH_BASE}${normalizedPath}`;
      const isFormData =
        typeof FormData !== "undefined" && options.body instanceof FormData;

      const res = await fetch(url, {
        ...options,
        headers: {
          ...(isFormData ? {} : { "Content-Type": "application/json" }),
          ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          ...(options.headers || {}),
        },
      });

      const data = await parseJson(res, url);
      if (!res.ok) {
        const err = new Error(data?.message || `Request failed (${res.status}).`);
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    },
    [token]
  );

  useEffect(() => {
    const seq = ++sessionSeqRef.current;
    const activeToken = cleanToken(token);

    if (!activeToken) {
      setUser(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    (async () => {
      try {
        const data = await authFetch(
          "/me",
          { method: "GET", signal: controller.signal },
          activeToken
        );
        if (controller.signal.aborted || seq !== sessionSeqRef.current) return;

        const currentUser = data?.user || data?.data?.user || data;
        if (currentUser && typeof currentUser === "object") {
          setUser(currentUser);
          localStorage.setItem("user", JSON.stringify(currentUser));
        }
      } catch (err) {
        if (controller.signal.aborted || seq !== sessionSeqRef.current) return;
        if (err?.status === 401 || err?.status === 403) {
          clearStoredTokens();
          setToken("");
          setUser(null);
        }
      } finally {
        if (!controller.signal.aborted && seq === sessionSeqRef.current) {
          setLoading(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [token, authFetch]);

  const saveSession = useCallback((data) => {
    sessionSeqRef.current += 1;
    const nextToken = cleanToken(
      data?.token || data?.accessToken || data?.data?.token || ""
    );
    const nextUser = data?.user || data?.data?.user || null;

    if (nextToken) {
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("accessToken");
      localStorage.setItem("token", nextToken);
      setToken(nextToken);
    }

    if (nextUser && typeof nextUser === "object") {
      localStorage.setItem("user", JSON.stringify(nextUser));
      setUser(nextUser);
    } else if (nextToken) {
      localStorage.removeItem("user");
      setUser(null);
    }
  }, []);

  const login = useCallback(
    async (email, password, isAdmin = false) => {
      const endpoint = isAdmin ? "/admin/login" : "/login";
      const data = await authFetch(endpoint, {
        method: "POST",
        body: JSON.stringify({
          email: String(email || "").trim().toLowerCase(),
          password,
        }),
      });
      saveSession(data);
      return data?.user || data?.data?.user || null;
    },
    [authFetch, saveSession]
  );

  const signup = useCallback(
    async ({ name, email, password, role }) => {
      const data = await authFetch("/register", {
        method: "POST",
        body: JSON.stringify({
          name: String(name || "").trim(),
          email: String(email || "").trim().toLowerCase(),
          password,
          role,
        }),
      });
      saveSession(data);
      return data?.user || data?.data?.user || null;
    },
    [authFetch, saveSession]
  );

  return (
    <AuthContext.Provider
      value={{ token, user, loading, authFetch, login, signup, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
};  
