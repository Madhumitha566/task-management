import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Moon,
  User,
  Mail,
  Shield,
  Lock,
  LogOut,
  CheckCircle2,
} from "lucide-react";

const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const API_URL = RAW_API_URL.replace(/\/+$/, "");

const ROLE_STYLES = {
  admin: "bg-purple-100 text-purple-700 border-purple-200",
  manager: "bg-blue-100 text-blue-700 border-blue-200",
  member: "bg-slate-100 text-slate-700 border-slate-200",
};

const parseJsonResponse = async (res, url) => {
  const raw = await res.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(
      `Expected JSON from ${url} (status ${res.status}), got: ${raw.slice(0, 120)}`
    );
  }
};

const readStoredToken = () =>
  localStorage.getItem("token") ||
  localStorage.getItem("accessToken") ||
  sessionStorage.getItem("token") ||
  sessionStorage.getItem("accessToken") ||
  "";

const readStoredUser = () => {
  try {
    const raw =
      localStorage.getItem("user") || sessionStorage.getItem("user") || "";
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const clearAuthStorage = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("accessToken");
  localStorage.removeItem("user");
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("user");
};

const Settings = ({
  user,
  onSaveProfile,
  onChangePassword,
  onLogout,
}) => {
  const navigate = useNavigate();
  const storedUser = readStoredUser();
  const initialUser = user ||
    storedUser || {
      name: "Avinash Kumar",
      email: "user.greatstack@gmail.com",
      role: "admin",
      workspace: "Spotify Inc",
    };

  const [globalSearch, setGlobalSearch] = useState("");
  const [role, setRole] = useState(initialUser.role || "member");
  const [workspaceName, setWorkspaceName] = useState(
    initialUser.workspace || "Spotify Inc"
  );
  const [profile, setProfile] = useState({
    name: initialUser.name || "",
    email: initialUser.email || "",
  });
  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    const token = readStoredToken();
    if (!token) {
      setErrorMessage("No auth token found. Showing cached profile details.");
      return;
    }

    const controller = new AbortController();
    const headers = { Authorization: `Bearer ${token}` };

    const fetchCurrentUser = async () => {
      const url = `${API_URL}/api/auth/me`;
      try {
        const res = await fetch(url, {
          headers,
          signal: controller.signal,
        });
        const data = await parseJsonResponse(res, url);

        if (!res.ok) {
          if (res.status === 401) {
            clearAuthStorage();
            navigate("/login", { replace: true });
            return;
          }
          setErrorMessage(
            data.message || `Could not sync profile from /api/auth/me (${res.status}).`
          );
          return;
        }

        const current = data.user || data.data?.user || data;
        if (current && (current.email || current.name)) {
          setProfile((prev) => ({
            name: current.name ?? prev.name,
            email: current.email ?? prev.email,
          }));
          if (current.workspace) setWorkspaceName(current.workspace);
          if (current.role) setRole(current.role);
          localStorage.setItem(
            "user",
            JSON.stringify({
              ...(storedUser || {}),
              ...current,
            })
          );
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        setErrorMessage(
          err?.message || "Failed to reach /api/auth/me. Showing cached profile."
        );
      }
    };

    fetchCurrentUser();
    return () => controller.abort();
  }, [navigate]);

  const roleKey = (role || "member").toLowerCase();
  const roleBadgeClass = ROLE_STYLES[roleKey] || ROLE_STYLES.member;
  const initials =
    profile.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "A";

  const handleLogout = async () => {
    try {
      await onLogout?.();
    } finally {
      clearAuthStorage();
      navigate("/login", { replace: true });
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMessage("");
    setErrorMessage("");

    const payload = {
      name: profile.name.trim(),
      email: profile.email.trim().toLowerCase(),
    };

    try {
      if (!onSaveProfile) {
        setErrorMessage(
          "Profile update endpoint is not configured on /api/auth yet."
        );
        return;
      }

      const updatedUser = await onSaveProfile(payload);
      const nextUser = {
        ...(storedUser || {}),
        ...initialUser,
        ...updatedUser,
        ...payload,
        role: updatedUser?.role || roleKey,
      };
      localStorage.setItem("user", JSON.stringify(nextUser));
      setProfile({
        name: nextUser.name || "",
        email: nextUser.email || "",
      });
      if (nextUser.workspace) setWorkspaceName(nextUser.workspace);
      setSavedMessage("Profile settings updated.");
    } catch (err) {
      setErrorMessage(err?.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordMessage("");
    setPasswordError("");

    if (!passwords.currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }
    if (!passwords.newPassword || passwords.newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setUpdatingPassword(true);
    try {
      if (onChangePassword) {
        await onChangePassword({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        });
      } else {
        const token = readStoredToken();
        if (!token) {
          throw new Error("Please sign in again before updating your password.");
        }
        const url = `${API_URL}/api/auth/change-password`;
        const res = await fetch(url, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            currentPassword: passwords.currentPassword,
            newPassword: passwords.newPassword,
          }),
        });
        const data = await parseJsonResponse(res, url);
        if (!res.ok) {
          throw new Error(
            data.message || `Failed to update password (${res.status})`
          );
        }
      }

      setPasswordMessage("Password updated successfully.");
      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch (err) {
      setPasswordError(err?.message || "Could not update password.");
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="flex-1 h-screen bg-slate-50/40 flex flex-col overflow-hidden">
      {/* Fixed/Sticky Top Navbar */}
      <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search projects, tasks..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
        </div>

        <div className="flex items-center gap-3 ml-4">
          <button
            type="button"
            aria-label="Toggle theme"
            className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <Moon className="w-4 h-4" />
          </button>
          <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-semibold text-sm flex items-center justify-center">
            {initials}
          </div>
        </div>
      </header>

      {/* Scrollable Main Content */}
      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        <div className="max-w-5xl w-full mx-auto space-y-6">
          {/* Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
              <p className="text-sm text-slate-500 mt-1">
                Manage your profile details, role permissions, and account security
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-2 border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-sm font-medium px-4 py-2.5 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>

          {/* Profile Summary Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-full bg-blue-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg font-semibold text-slate-900 truncate">
                    {profile.name || "Unnamed User"}
                  </h2>
                  <span
                    className={`inline-block text-[11px] font-semibold uppercase tracking-wide px-2.5 py-0.5 rounded border ${roleBadgeClass}`}
                  >
                    {roleKey}
                  </span>
                </div>
                <p className="text-sm text-slate-500 truncate mt-0.5">
                  {profile.email}
                </p>
              </div>
            </div>

            
          </section>

          {/* Profile Form */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                Profile Information
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Update how your name and contact details appear across workspaces
              </p>
            </div>

            <form onSubmit={handleProfileSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={profile.name}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, name: e.target.value }))
                      }
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={profile.email}
                      onChange={(e) =>
                        setProfile((prev) => ({
                          ...prev,
                          email: e.target.value,
                        }))
                      }
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Account Role
                  </label>
                  <div className="relative">
                    <Shield className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={roleKey.toUpperCase()}
                      disabled
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {errorMessage && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                  {errorMessage}
                </div>
              )}

              {savedMessage && (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{savedMessage}</span>
                </div>
              )}

            </form>
          </section>

          {/* Security Card */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">
                Security & Password
              </h2>
            </div>

            <form onSubmit={handlePasswordSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Current Password
                  </label>
                  <input
                    type="password"
                    value={passwords.currentPassword}
                    onChange={(e) =>
                      setPasswords((p) => ({
                        ...p,
                        currentPassword: e.target.value,
                      }))
                    }
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={passwords.newPassword}
                    onChange={(e) =>
                      setPasswords((p) => ({
                        ...p,
                        newPassword: e.target.value,
                      }))
                    }
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={passwords.confirmPassword}
                    onChange={(e) =>
                      setPasswords((p) => ({
                        ...p,
                        confirmPassword: e.target.value,
                      }))
                    }
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {passwordError && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                  {passwordError}
                </div>
              )}

              {passwordMessage && (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{passwordMessage}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                >
                  {updatingPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Settings;