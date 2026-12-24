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
import { createContext, useContext, useEffect, useState } from "react";
import { API_URL, parseJson } from "../hooks/projectApi.js";

const AUTH_BASE = `${API_URL}/api/auth`;
const AuthContext = createContext(null);

const readStoredToken = () =>
  localStorage.getItem("token") ||
  localStorage.getItem("accessToken") ||
  sessionStorage.getItem("token") ||
  sessionStorage.getItem("accessToken") ||
  "";

const clearStoredTokens = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("user");
};

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => readStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const authFetch = async (path, options = {}, overrideToken) => {
    const activeToken = overrideToken ?? token ?? readStoredToken();
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = `${AUTH_BASE}${normalizedPath}`;

    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
        ...options.headers,
      },
    });

    const data = await parseJson(res, url);
    if (!res.ok) {
      throw new Error(data.message || `Request failed (${res.status}).`);
    }
    return data;
  };

  useEffect(() => {
    let active = true;

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    (async () => {
      try {
        const data = await authFetch("/me", {}, token);
        const currentUser = data.user || data.data?.user || data;
        if (active) {
          setUser(currentUser);
          localStorage.setItem("user", JSON.stringify(currentUser));
        }
      } catch {
        clearStoredTokens();
        if (active) {
          setToken("");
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
    const nextToken = data.token || data.accessToken || data.data?.token || "";
    const nextUser = data.user || data.data?.user || null;

    if (nextToken) {
      localStorage.setItem("token", nextToken);
      setToken(nextToken);
    }
    if (nextUser) {
      localStorage.setItem("user", JSON.stringify(nextUser));
      setUser(nextUser);
    }
  };

  const login = async (email, password, isAdmin = false) => {
    const endpoint = isAdmin ? "/admin/login" : "/login";
    const data = await authFetch(endpoint, {
      method: "POST",
      body: JSON.stringify({
        email: String(email || "").trim().toLowerCase(),
        password,
      }),
    });
    saveSession(data);
    return data.user || data.data?.user;
  };

  const signup = async ({ name, email, password, role }) => {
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
    return data.user || data.data?.user;
  };

  const logout = () => {
    clearStoredTokens();
    setToken("");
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

export const useAuth = () => useContext(AuthContext);