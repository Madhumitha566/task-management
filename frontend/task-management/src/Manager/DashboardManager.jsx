import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Moon,
  Sun,
  Plus,
  FolderOpen,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  User,
  Clock,
  LogOut,
} from "lucide-react";
import NewProjectForm from "../Admin/NewProjectForm";


const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const API_URL = RAW_API_URL
  .replace(/\/+$/, "")
  .replace(/\/api\/auth$/, "")
  .replace(/\/api$/, "");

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

const cleanToken = (raw) => {
  if (!raw) return "";
  const trimmed = String(raw).trim().replace(/^"+|"+$/g, "");
  if (!trimmed || trimmed === "undefined" || trimmed === "null") return "";
  return trimmed.startsWith("Bearer ") ? trimmed.slice(7).trim() : trimmed;
};

const getAuthToken = () => {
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

const clearAuthStorage = () => {
  for (const key of ["token", "accessToken", "user"]) {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
};

const normalizeStatus = (status) => {
  const s = String(status || "planning")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  return s === "onhold" ? "onhold" : s;
};

const normalizeTaskStatus = (status) => {
  const s = String(status || "todo")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  if (s === "done" || s === "completed") return "done";
  if (s === "inprogress" || s === "active") return "inprogress";
  return "todo";
};

const isTaskOverdue = (task, nowMs = Date.now()) => {
  const status = normalizeTaskStatus(task?.Status ?? task?.status);
  if (status === "done") return false;
  const rawDue = task?.DueDate ?? task?.dueDate;
  if (!rawDue) return false;
  const dueMs = new Date(rawDue).getTime();
  return !Number.isNaN(dueMs) && dueMs < nowMs;
};

const normalizeEmailArray = (input) => {
  if (!input) return [];
  const raw = Array.isArray(input)
    ? input
    : String(input)
        .split(",")
        .map((s) => s.trim());
  return [
    ...new Set(raw.map((e) => String(e).trim().toLowerCase()).filter(Boolean)),
  ];
};

const filterByRole = (list, targetRole) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((user) => {
    if (!user || String(user.role || "").toLowerCase() !== targetRole)
      return false;
    const email = String(user.email || "").trim().toLowerCase();
    if (!email || seen.has(email)) return false;
    seen.add(email);
    return true;
  });
};

const extractId = (val) => {
  if (!val) return "";
  if (typeof val === "object") return String(val._id || val.id || "");
  return String(val);
};

const extractUserName = (source) => {
  if (!source) return "";
  if (typeof source === "string") return source.trim();
  const u = source.user || source.data?.user || source.data || source;
  if (typeof u === "string") return u.trim();
  const full =
    u?.name ||
    u?.fullName ||
    [u?.firstName, u?.lastName].filter(Boolean).join(" ") ||
    u?.username ||
    "";
  return String(full).trim();
};

const getStoredUserName = () => {
  for (const storage of [localStorage, sessionStorage]) {
    try {
      const raw = storage.getItem("user");
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const name = extractUserName(parsed);
      if (name) return name;
    } catch {
      // Ignore malformed storage entries
    }
  }
  return "";
};

const toSchemaPayload = (payload, memberEmails) => {
  const rawMembers = normalizeEmailArray(
    payload.TeamMember ?? payload.TeamMembers ?? payload.teamMembers
  );
  const teamMembers =
    memberEmails && memberEmails.size > 0
      ? rawMembers.filter((email) => memberEmails.has(email))
      : rawMembers;

  const projectLead = String(payload.ProjectLead ?? payload.lead ?? "")
    .trim()
    .toLowerCase();

  const body = {
    ProjectName: String(payload.ProjectName ?? payload.name ?? "").trim(),
    Description: String(
      payload.Description ?? payload.description ?? "No description provided"
    ).trim(),
    Status: normalizeStatus(payload.Status ?? payload.status),
    Priority: String(payload.Priority ?? payload.priority ?? "medium").toLowerCase(),
    TeamMember: teamMembers.length > 0 ? teamMembers : rawMembers,
  };

  if (projectLead) body.ProjectLead = projectLead;
  if (payload.StartDate || payload.startDate) {
    body.StartDate = payload.StartDate ?? payload.startDate;
  }
  if (payload.EndDate || payload.endDate) {
    body.EndDate = payload.EndDate ?? payload.endDate;
  }

  return body;
};

const DashboardManager = ({
  onLogout,
  userName = "",
  members: externalMembers,
  managers: externalManagers,
}) => {
  const navigate = useNavigate();
  const toastTimerRef = useRef(null);
  const isMountedRef = useRef(true);
  const loggingOutRef = useRef(false);

  const [adminName, setAdminName] = useState(
    () => extractUserName(userName) || getStoredUserName() || "Admin"
  );
  const [darkMode, setDarkMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [hasStatsPayload, setHasStatsPayload] = useState(false);
  const [taskStats, setTaskStats] = useState({
    counts: { total: 0, inProgress: 0, overdue: 0, done: 0 },
    tasksDetails: [],
    inProgressTasks: [],
    overdueTasks: [],
  });
  const [assignees, setAssignees] = useState({ managers: [], members: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState("");
  const [errorBanner, setErrorBanner] = useState("");

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const propName = extractUserName(userName);
    if (propName) setAdminName(propName);
  }, [userName]);

  const managers = useMemo(() => {
    const source =
      Array.isArray(externalManagers) && externalManagers.length > 0
        ? externalManagers
        : assignees.managers;
    return filterByRole(source, "manager");
  }, [externalManagers, assignees.managers]);

  const members = useMemo(() => {
    const source =
      Array.isArray(externalMembers) && externalMembers.length > 0
        ? externalMembers
        : assignees.members;
    return filterByRole(source, "member");
  }, [externalMembers, assignees.members]);

  const managerEmailSet = useMemo(
    () => new Set(managers.map((m) => m.email.toLowerCase())),
    [managers]
  );

  const memberEmailSet = useMemo(
    () => new Set(members.map((m) => m.email.toLowerCase())),
    [members]
  );

const handleLogout = useCallback(async () => {
  try {
    await onLogout?.();
  } finally {
    for (const key of ["token", "accessToken", "user"]) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    navigate("/login", { replace: true });
    window.setTimeout(() => {
      if (window.location.pathname !== "/login") {
        window.location.replace("/login");
      }
    }, 50);
  }
}, [navigate, onLogout]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setIsLoading(false);
      setErrorBanner("Authentication token missing. Please log in again.");
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };
    const controller = new AbortController();

    const handleUnauthorized = () => {
      clearAuthStorage();
      if (!controller.signal.aborted && isMountedRef.current) {
        setErrorBanner("Session expired. Please log in again.");
        setIsLoading(false);
      }
    };

    const fetchCurrentUser = async () => {
      const url = `${API_URL}/api/auth/me`;
      try {
        const res = await fetch(url, {
          headers,
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) return;
        const data = await parseJsonResponse(res, url);
        if (controller.signal.aborted) return;
        const backendName = extractUserName(data);
        if (backendName) {
          setAdminName(backendName);
          const userObj = data.user || data.data?.user || data;
          if (userObj && typeof userObj === "object") {
            localStorage.setItem("user", JSON.stringify(userObj));
          }
        }
      } catch {
        // Keep fallback name
      }
    };

    const fetchProjects = async () => {
      const url = `${API_URL}/api/projects`;
      try {
        const res = await fetch(url, { headers, signal: controller.signal });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        const data = await parseJsonResponse(res, url);
        if (controller.signal.aborted) return;
        if (!res.ok) {
          throw new Error(
            data.message || `Failed to load projects (${res.status})`
          );
        }
        const list = Array.isArray(data) ? data : data.projects || [];
        setProjects(list);
        setErrorBanner("");
      } catch (err) {
        if (err?.name !== "AbortError") {
          setErrorBanner(err?.message || "Could not load projects.");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    const fetchTasks = async () => {
      const url = `${API_URL}/api/tasks`;
      try {
        const res = await fetch(url, { headers, signal: controller.signal });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) return;
        const data = await parseJsonResponse(res, url);
        if (controller.signal.aborted) return;
        const list = Array.isArray(data) ? data : data.tasks || [];
        setTasks(list);
      } catch {
        // Ignore aborted/network errors
      }
    };

    const fetchTaskStats = async () => {
      const url = `${API_URL}/api/tasks/stats`;
      try {
        const res = await fetch(url, { headers, signal: controller.signal });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) return;
        const data = await parseJsonResponse(res, url);
        if (controller.signal.aborted) return;
        setHasStatsPayload(true);
        setTaskStats({
          counts: data.counts || { total: 0, inProgress: 0, overdue: 0, done: 0 },
          tasksDetails: data.tasksDetails || [],
          inProgressTasks: data.inProgressTasks || [],
          overdueTasks: data.overdueTasks || [],
        });
      } catch {
        // Ignore aborted/network errors
      }
    };

    const fetchAssignees = async () => {
      const url = `${API_URL}/api/auth/assignees`;
      try {
        const res = await fetch(url, { headers, signal: controller.signal });
        if (!res.ok) return;
        const data = await parseJsonResponse(res, url);
        if (controller.signal.aborted) return;
        setAssignees({
          managers: filterByRole(data.managers, "manager"),
          members: filterByRole(data.members, "member"),
        });
      } catch {
        // Fallback to form defaults
      }
    };

    Promise.allSettled([
      fetchCurrentUser(),
      fetchProjects(),
      fetchTasks(),
      fetchTaskStats(),
      fetchAssignees(),
    ]);

    return () => controller.abort();
  }, []);

  const handleCreateProject = async (payload) => {
    const body = toSchemaPayload(payload, memberEmailSet);

    if (!body.ProjectName) {
      throw new Error("Project name is required.");
    }

    if (
      body.ProjectLead &&
      managerEmailSet.size > 0 &&
      !managerEmailSet.has(body.ProjectLead)
    ) {
      throw new Error("Project Lead must be a user with the manager role.");
    }

    const token = getAuthToken();
    if (!token) {
      throw new Error("Authentication token missing. Please log in again.");
    }

    const url = `${API_URL}/api/projects`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const data = await parseJsonResponse(res, url);
    if (!res.ok) {
      const details = Array.isArray(data.errors)
        ? data.errors.map((e) => e.msg || e.message || e).join(", ")
        : "";
      throw new Error(
        details || data.message || `Failed to create project (${res.status})`
      );
    }

    const created = data.project || data;
    const createdId = extractId(created._id ?? created.id);
    setProjects((prev) => {
      const deduped = createdId
        ? prev.filter((p) => extractId(p._id ?? p.id) !== createdId)
        : prev;
      return [created, ...deduped];
    });
    setErrorBanner("");
    setToast(`Project "${created.ProjectName || body.ProjectName}" created.`);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setToast("");
    }, 3500);
    return created;
  };

  const tasksDetails = useMemo(
    () => (taskStats.tasksDetails.length > 0 ? taskStats.tasksDetails : tasks),
    [taskStats.tasksDetails, tasks]
  );

  const inProgressTasks = useMemo(
    () =>
      taskStats.inProgressTasks.length > 0
        ? taskStats.inProgressTasks
        : tasksDetails.filter(
            (t) => normalizeTaskStatus(t?.Status ?? t?.status) === "inprogress"
          ),
    [taskStats.inProgressTasks, tasksDetails]
  );

  const overdueTasks = useMemo(() => {
    if (taskStats.overdueTasks.length > 0) return taskStats.overdueTasks;
    const now = Date.now();
    return tasksDetails.filter((t) => isTaskOverdue(t, now));
  }, [taskStats.overdueTasks, tasksDetails]);

  const completedTasksCount = useMemo(() => {
    if (hasStatsPayload && typeof taskStats.counts?.done === "number") {
      return taskStats.counts.done;
    }
    return tasksDetails.filter(
      (t) => normalizeTaskStatus(t?.Status ?? t?.status) === "done"
    ).length;
  }, [hasStatsPayload, taskStats.counts?.done, tasksDetails]);

  const totalTasksCount = hasStatsPayload
    ? taskStats.counts?.total ?? tasksDetails.length
    : tasksDetails.length;

  const inProgressCount = hasStatsPayload
    ? taskStats.counts?.inProgress ?? inProgressTasks.length
    : inProgressTasks.length;

  const overdueCount = hasStatsPayload
    ? taskStats.counts?.overdue ?? overdueTasks.length
    : overdueTasks.length;

  const totalProjects = projects.length;

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => {
      const title = p.ProjectName ?? p.name ?? "";
      const desc = p.Description ?? p.description ?? "";
      const lead = p.ProjectLead ?? "";
      const team = normalizeEmailArray(p.TeamMember ?? p.TeamMembers).join(" ");
      return (
        title.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q) ||
        lead.toLowerCase().includes(q) ||
        team.includes(q)
      );
    });
  }, [projects, searchQuery]);

  const stats = [
    {
      label: "Total Projects",
      value: totalProjects,
      subtext: "all active projects",
      icon: FolderOpen,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
    },
    {
      label: "Tasks Details",
      value: totalTasksCount,
      subtext: `${completedTasksCount} completed`,
      icon: CheckCircle2,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-600",
    },
    {
      label: "In Progress Tasks",
      value: inProgressCount,
      subtext: "currently active",
      icon: Clock,
      iconBg: "bg-purple-50",
      iconColor: "text-purple-600",
    },
    {
      label: "Overdue Tasks",
      value: overdueCount,
      subtext: "need attention",
      icon: AlertTriangle,
      iconBg: "bg-amber-50",
      iconColor: "text-amber-500",
    },
  ];

  const sideWidgets = [
    {
      title: "Tasks Details",
      count: totalTasksCount,
      items: tasksDetails,
      emptyText: "No tasks yet",
      icon: User,
      badgeBg: "bg-emerald-50",
      badgeText: "text-emerald-700",
    },
    {
      title: "Overdue Tasks",
      count: overdueCount,
      items: overdueTasks,
      emptyText: "No overdue tasks",
      icon: AlertTriangle,
      badgeBg: "bg-rose-50",
      badgeText: "text-rose-600",
    },
    {
      title: "In Progress Tasks",
      count: inProgressCount,
      items: inProgressTasks,
      emptyText: "No tasks in progress",
      icon: Clock,
      badgeBg: "bg-blue-50",
      badgeText: "text-blue-600",
    },
  ];

  const shellCls = darkMode
    ? "bg-slate-950 text-slate-100"
    : "bg-slate-50/60 text-slate-900";
  const surfaceCls = darkMode
    ? "bg-slate-900 border-slate-800"
    : "bg-white border-slate-200";

  return (
    <div className={`flex-1 min-h-screen ${shellCls} flex flex-col`}>
      <header
        className={`fixed top-0 left-0 right-0 lg:left-64 z-30 h-16 border-b px-6 flex items-center justify-between gap-4 ${surfaceCls}`}
      >
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects, tasks..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
          />
        </div>

        <div className="flex items-center gap-3 shrink-0">

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Logout"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 disabled:opacity-60 text-xs font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{loggingOut ? "Signing out..." : "Logout"}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 pt-24 p-6 lg:p-8 lg:pt-24">
        <div className="max-w-7xl w-full mx-auto space-y-6">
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

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">Welcome back, {adminName}</h1>
              <p className="text-sm text-slate-500 mt-1">
                Admin overview across all projects and tasks
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className={`border rounded-xl p-5 flex items-start justify-between ${surfaceCls}`}
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {stat.label}
                    </p>
                    <p className="text-2xl font-bold mt-1">{stat.value}</p>
                    <p className="text-xs text-slate-400 mt-2">{stat.subtext}</p>
                  </div>
                  <div className={`${stat.iconBg} p-2.5 rounded-lg`}>
                    <Icon className={`w-5 h-5 ${stat.iconColor}`} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className={`border rounded-xl overflow-hidden ${surfaceCls}`}>
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-base font-semibold">Project Overview</h2>
                  <button
                    type="button"
                    onClick={() => navigate("/admin/projects")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    View all
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {isLoading ? (
                  <div className="p-6 space-y-3">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-14 animate-pulse rounded-lg bg-slate-100"
                      />
                    ))}
                  </div>
                ) : filteredProjects.length === 0 ? (
                  <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
                    <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                      <FolderOpen className="w-7 h-7 text-slate-400" />
                    </div>
                    <p className="text-sm font-medium text-slate-600 mb-4">
                      No projects yet
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsCreateOpen(true)}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
                    >
                      Create your First Project
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredProjects.slice(0, 5).map((project, idx) => {
                      const projectId = extractId(project._id ?? project.id);
                      const title = project.ProjectName ?? project.name;
                      const desc = project.Description ?? project.description;
                      const status =
                        project.Status ?? project.status ?? "planning";
                      const team = normalizeEmailArray(
                        project.TeamMember ?? project.TeamMembers
                      );
                      const openProject = () => {
                        if (projectId) navigate(`/admin/projects/${projectId}`);
                      };
                      return (
                        <div
                          key={projectId || idx}
                          role={projectId ? "button" : undefined}
                          tabIndex={projectId ? 0 : undefined}
                          onClick={openProject}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openProject();
                            }
                          }}
                          className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">
                              {title}
                            </p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {desc || "No description"}
                            </p>
                            {(project.ProjectLead || team.length > 0) && (
                              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                {project.ProjectLead &&
                                  `Lead (Manager): ${project.ProjectLead}`}
                                {project.ProjectLead && team.length > 0 && " · "}
                                {team.length > 0 &&
                                  `Members (${team.length}): ${team.join(", ")}`}
                              </p>
                            )}
                          </div>
                          <span className="text-xs font-medium capitalize px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 shrink-0">
                            {status === "onhold" ? "on hold" : status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className={`border rounded-xl overflow-hidden ${surfaceCls}`}>
                <div className="px-6 py-4 border-b border-slate-100">
                  <h2 className="text-base font-semibold">Recent Activity</h2>
                </div>
                {tasksDetails.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-400">
                    No recent activity yet
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {tasksDetails.slice(0, 5).map((task, idx) => (
                      <div
                        key={extractId(task._id ?? task.id) || idx}
                        className="px-6 py-3 flex items-center justify-between gap-4 text-sm"
                      >
                        <span className="font-medium truncate">
                          {task.TaskTitle ?? task.title ?? "Untitled Task"}
                        </span>
                        <span className="text-xs text-slate-500 capitalize shrink-0">
                          {String(
                            task.Status ?? task.status ?? "todo"
                          ).toLowerCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-6">
              {sideWidgets.map((widget) => {
                const Icon = widget.icon;
                const items = widget.items || [];
                return (
                  <div
                    key={widget.title}
                    className={`border rounded-xl overflow-hidden ${surfaceCls}`}
                  >
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-slate-500" />
                        <h3 className="text-sm font-semibold">{widget.title}</h3>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md ${widget.badgeBg} ${widget.badgeText}`}
                      >
                        {widget.count}
                      </span>
                    </div>
                    {items.length === 0 ? (
                      <div className="py-10 px-5 text-center text-xs text-slate-400">
                        {widget.emptyText}
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {items.slice(0, 4).map((task, idx) => {
                          const projectId = extractId(
                            task?.ProjectId ?? task?.projectId
                          );
                          const openTask = () => {
                            if (projectId) {
                              navigate(`/admin/projects/${projectId}/tasks`);
                            }
                          };
                          return (
                            <li
                              key={extractId(task?._id ?? task?.id) || idx}
                              role={projectId ? "button" : undefined}
                              tabIndex={projectId ? 0 : undefined}
                              onClick={openTask}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  openTask();
                                }
                              }}
                              className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 cursor-pointer"
                            >
                              <span className="font-medium truncate">
                                {task?.TaskTitle ??
                                  task?.title ??
                                  "Untitled Task"}
                              </span>
                              <span className="text-slate-400 shrink-0 capitalize">
                                {String(
                                  task?.Status ?? task?.status ?? "todo"
                                ).toLowerCase()}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      <NewProjectForm
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreateProject={handleCreateProject}
        managers={managers}
        members={members}
      />
    </div>
  );
};

export default DashboardManager