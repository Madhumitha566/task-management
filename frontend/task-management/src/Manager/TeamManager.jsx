import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Moon,
  UserPlus,
  Users,
  Activity,
  Shield,
  X,
  LogOut,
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

const TeamManager = ({
  members,
  activeProjectsCount,
  totalTasksCount,
  onInviteMember,
  onLogout,
}) => {
  const navigate = useNavigate();
  const [globalSearch, setGlobalSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "member",
  });
  const [teamList, setTeamList] = useState(Array.isArray(members) ? members : []);
  const [projectsCount, setProjectsCount] = useState(
    typeof activeProjectsCount === "number" ? activeProjectsCount : 0
  );
  const [tasksCount, setTasksCount] = useState(
    typeof totalTasksCount === "number" ? totalTasksCount : 0
  );
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    const loadTeamData = async () => {
      setLoading(true);
      try {
        const usersUrl = `${API_URL}/api/auth`;
        const usersRes = await fetch(usersUrl, { headers });
        const usersData = await parseJsonResponse(usersRes, usersUrl);

        if (!usersRes.ok) {
          throw new Error(
            usersData.message || `Failed to load team members (${usersRes.status})`
          );
        }

        const list = Array.isArray(usersData.users)
          ? usersData.users
          : Array.isArray(usersData)
            ? usersData
            : [];
        setTeamList(list);
        setErrorBanner("");
      } catch (err) {
        if (Array.isArray(members) && members.length > 0) {
          setTeamList(members);
        }
        setErrorBanner(err?.message || "Could not load team members.");
      } finally {
        setLoading(false);
      }

      if (typeof activeProjectsCount !== "number") {
        try {
          const projUrl = `${API_URL}/api/projects`;
          const projRes = await fetch(projUrl, { headers });
          if (projRes.ok) {
            const projData = await parseJsonResponse(projRes, projUrl);
            const list = Array.isArray(projData)
              ? projData
              : projData.projects || [];
            setProjectsCount(list.length);
          }
        } catch {
          // Keep existing count
        }
      }

      if (typeof totalTasksCount !== "number") {
        try {
          const taskUrl = `${API_URL}/api/tasks`;
          const taskRes = await fetch(taskUrl, { headers });
          if (taskRes.ok) {
            const taskData = await parseJsonResponse(taskRes, taskUrl);
            const list = Array.isArray(taskData)
              ? taskData
              : taskData.tasks || [];
            setTasksCount(list.length);
          }
        } catch {
          // Keep existing count
        }
      }
    };

    loadTeamData();
  }, [activeProjectsCount, totalTasksCount, members]);

  const filteredMembers = useMemo(() => {
    const q = `${memberSearch} ${globalSearch}`.trim().toLowerCase();
    if (!q) return teamList;
    return teamList.filter(
      (m) =>
        m.name?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.role?.toLowerCase().includes(q)
    );
  }, [teamList, memberSearch, globalSearch]);

  const handleLogout = async () => {
    try {
      await onLogout?.();
    } finally {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");
      navigate("/login", { replace: true });
    }
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    setErrorBanner("");

    const email = inviteForm.email.trim().toLowerCase();
    const name = inviteForm.name.trim() || email.split("@")[0];
    const role = ["admin", "manager", "member"].includes(inviteForm.role)
      ? inviteForm.role
      : "member";

    if (!email) return;

    setSubmitting(true);
    try {
      let createdUser;

      if (onInviteMember) {
        createdUser = await onInviteMember({
          name,
          email,
          password: inviteForm.password,
          role,
        });
      } else {
        const token = localStorage.getItem("token");
        const url = `${API_URL}/api/auth`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            name,
            email,
            password: inviteForm.password || "TempPass@123",
            role,
          }),
        });
        const data = await parseJsonResponse(res, url);
        if (!res.ok) {
          throw new Error(
            data.message || `Failed to invite member (${res.status})`
          );
        }
        createdUser = data.user || {
          _id: String(Date.now()),
          name,
          email,
          role,
        };
      }

      setTeamList((prev) => [createdUser, ...prev]);
      setToast(`Added ${createdUser.email} as ${createdUser.role}.`);
      setTimeout(() => setToast(""), 3500);
      setInviteForm({ name: "", email: "", password: "", role: "member" });
      setIsInviteOpen(false);
    } catch (err) {
      setErrorBanner(err?.message || "Could not add team member.");
    } finally {
      setSubmitting(false);
    }
  };

  const stats = [
    {
      label: "Total Members",
      value: teamList.length,
      icon: Users,
      iconWrap: "bg-blue-50 text-blue-600 border-blue-100",
    },
    {
      label: "Active Projects",
      value:
        typeof activeProjectsCount === "number"
          ? activeProjectsCount
          : projectsCount,
      icon: Activity,
      iconWrap: "bg-emerald-50 text-emerald-600 border-emerald-100",
    },
    {
      label: "Total Tasks",
      value: typeof totalTasksCount === "number" ? totalTasksCount : tasksCount,
      icon: Shield,
      iconWrap: "bg-purple-50 text-purple-600 border-purple-100",
    },
  ];

  return (
    <div className="flex-1 min-h-screen bg-slate-50/40 flex flex-col">
      {/* Top Navbar */}
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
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
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 text-xs font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium px-4 py-2.5 rounded-lg">
            {toast}
          </div>
        )}

        {errorBanner && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium px-4 py-2.5 rounded-lg">
            {errorBanner}
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Team</h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage team members and their contributions
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsInviteOpen(true)}
            className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg shadow-sm transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Invite Member
          </button>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {stat.label}
                  </p>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5">
                    {stat.value}
                  </p>
                </div>
                <div className={`p-2.5 rounded-lg border ${stat.iconWrap}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Member Search */}
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            placeholder="Search team members..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
          />
        </div>

        {/* Members Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/50">
                  <th className="py-3.5 px-6">Name</th>
                  <th className="py-3.5 px-6">Email</th>
                  <th className="py-3.5 px-6">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-12 px-6 text-center text-slate-400"
                    >
                      Loading team members...
                    </td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-12 px-6 text-center text-slate-400"
                    >
                      No team members found
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((member) => {
                    const roleKey = (member.role || "member").toLowerCase();
                    const badgeClass =
                      ROLE_STYLES[roleKey] || ROLE_STYLES.member;
                    const initial =
                      member.name?.trim()?.[0]?.toUpperCase() || "U";

                    return (
                      <tr
                        key={member._id || member.id || member.email}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center text-xs font-bold shrink-0">
                              {initial}
                            </div>
                            <span className="font-medium text-slate-900">
                              {member.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-4 px-6 text-slate-500">
                          {member.email}
                        </td>
                        <td className="py-4 px-6">
                          <span
                            className={`inline-block text-[11px] font-semibold uppercase tracking-wide px-2.5 py-0.5 rounded border ${badgeClass}`}
                          >
                            {roleKey}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Invite Member Modal */}
      {isInviteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">
                Invite Team Member
              </h2>
              <button
                type="button"
                onClick={() => setIsInviteOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={inviteForm.name}
                  onChange={(e) =>
                    setInviteForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="Jane Doe"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) =>
                    setInviteForm((f) => ({ ...f, email: e.target.value }))
                  }
                  placeholder="jane@company.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Temporary Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={inviteForm.password}
                  onChange={(e) =>
                    setInviteForm((f) => ({ ...f, password: e.target.value }))
                  }
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Role
                </label>
                <select
                  value={inviteForm.role}
                  onChange={(e) =>
                    setInviteForm((f) => ({ ...f, role: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="member">Member</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(false)}
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg"
                >
                  {submitting ? "Sending..." : "Send Invite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamManager