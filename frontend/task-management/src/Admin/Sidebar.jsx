import React, { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  FolderOpen,
  Users,
  Settings,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  Menu,
  X,
  ListChecks,
  BarChart3,
  Calendar,
  SlidersHorizontal,
} from "lucide-react";

const RAW_API_URL = (
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const API_BASE = RAW_API_URL.endsWith("/api")
  ? RAW_API_URL
  : `${RAW_API_URL}/api`;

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

const getProjectStatusDot = (status) => {
  switch (String(status || "active").toLowerCase()) {
    case "completed":
      return "bg-emerald-500";
    case "onhold":
    case "on-hold":
      return "bg-amber-500";
    case "cancelled":
      return "bg-rose-500";
    default:
      return "bg-blue-600";
  }
};

const normalizeTaskStatus = (status) => {
  const s = String(status || "todo")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  if (s === "done" || s === "completed") {
    return { label: "done", dot: "bg-emerald-500" };
  }
  if (s === "inprogress" || s === "active") {
    return { label: "in progress", dot: "bg-amber-400" };
  }
  return { label: "todo", dot: "bg-slate-400" };
};

const extractId = (val) => {
  if (!val) return "";
  if (typeof val === "object") return String(val._id || val.id || "");
  return String(val);
};

const getLatestHistoryEntry = (history) => {
  if (!Array.isArray(history) || history.length === 0) return null;
  return [...history]
    .filter(Boolean)
    .sort((a, b) => {
      const ta = new Date(
        a?.timestamp || a?.updatedAt || a?.createdAt || 0
      ).getTime();
      const tb = new Date(
        b?.timestamp || b?.updatedAt || b?.createdAt || 0
      ).getTime();
      return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
    })[0];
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

const Sidebar = ({
  workspaceName = "my work",
  workspaceCount = 2,
  workspaceId = "",
  projectId = "",
  taskCount = 0,
  myTasks = [],
  projects = [],
  taskHistory = [],
  onSelectTask,
}) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const disabledStatsRef = useRef(new Set());

  const [mobileOpen, setMobileOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(true);
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [expandedProjects, setExpandedProjects] = useState({});
  const [fetchedTasks, setFetchedTasks] = useState([]);
  const [taskStats, setTaskStats] = useState({
    counts: { total: 0, inProgress: 0, overdue: 0, done: 0 },
    tasksDetails: [],
    inProgressTasks: [],
    overdueTasks: [],
  });

  const navItems = [
    { label: "Dashboard", path: "/admin", end: true, icon: LayoutGrid },
    { label: "Projects", path: "/admin/projects", icon: FolderOpen },
    { label: "Team", path: "/admin/team", icon: Users },
    { label: "Settings", path: "/admin/settings", icon: Settings },
  ];

  const workspaceInitial = workspaceName?.trim()?.[0]?.toUpperCase() || "S";
  const hasExternalTasks = taskHistory.length > 0 || myTasks.length > 0;

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const effectiveTasks = useMemo(() => {
    if (myTasks.length > 0) return myTasks;
    if (fetchedTasks.length > 0) return fetchedTasks;
    if (taskStats.tasksDetails.length > 0) return taskStats.tasksDetails;
    return taskHistory;
  }, [myTasks, fetchedTasks, taskStats.tasksDetails, taskHistory]);

  const displayTaskCount =
    myTasks.length > 0
      ? myTasks.length
      : taskCount ||
        taskStats.counts?.total ||
        fetchedTasks.length ||
        taskHistory.length;

  const latestHistory = useMemo(
    () => getLatestHistoryEntry(taskHistory),
    [taskHistory]
  );

  useEffect(() => {
    if (hasExternalTasks) return;

    const token = getAuthToken();
    if (!token) return;

    const controller = new AbortController();
    const headers = { Authorization: `Bearer ${token}` };
    const statsKey = projectId || "__all__";

    const loadTasksAndStats = async () => {
      try {
        const tasksUrl = projectId
          ? `${API_BASE}/projects/${encodeURIComponent(projectId)}/tasks`
          : `${API_BASE}/tasks`;
        const tasksRes = await fetch(tasksUrl, {
          headers,
          signal: controller.signal,
        });
        if (tasksRes.ok) {
          const tasksData = await parseJsonResponse(tasksRes, tasksUrl);
          const list = Array.isArray(tasksData)
            ? tasksData
            : tasksData.tasks || [];
          if (!controller.signal.aborted) {
            setFetchedTasks(list);
          }
        }
      } catch {
        // Ignore abort/network errors
      }

      if (disabledStatsRef.current.has(statsKey)) return;

      try {
        const statsUrl = projectId
          ? `${API_BASE}/tasks/stats?projectId=${encodeURIComponent(projectId)}`
          : `${API_BASE}/tasks/stats`;
        const statsRes = await fetch(statsUrl, {
          headers,
          signal: controller.signal,
        });
        if (statsRes.status === 404 || statsRes.status === 400) {
          disabledStatsRef.current.add(statsKey);
          return;
        }
        if (statsRes.ok) {
          const statsData = await parseJsonResponse(statsRes, statsUrl);
          if (!controller.signal.aborted) {
            setTaskStats({
              counts: statsData.counts || {
                total: 0,
                inProgress: 0,
                overdue: 0,
                done: 0,
              },
              tasksDetails: statsData.tasksDetails || [],
              inProgressTasks: statsData.inProgressTasks || [],
              overdueTasks: statsData.overdueTasks || [],
            });
          }
        }
      } catch {
        // Ignore abort/network errors
      }
    };

    loadTasksAndStats();
    return () => controller.abort();
  }, [hasExternalTasks, projectId]);

  const toggleProjectExpand = (id) => {
    setExpandedProjects((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sidebarBody = (
    <div className="h-full flex flex-col bg-white border-r border-slate-200">
      <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <Link
          to={workspaceId ? `/admin/workspaces/${workspaceId}` : "/admin"}
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 min-w-0"
        >
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
            {workspaceInitial}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              My work
            </p>
           
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-5">
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* My Tasks Section */}
        <div>
          <button
            type="button"
            onClick={() => setTasksOpen((o) => !o)}
            className="w-full flex items-center justify-between px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-800"
          >
            <span className="flex items-center gap-1.5">
              {tasksOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              My Tasks
            </span>
            <span className="bg-slate-100 text-slate-700 text-[11px] font-semibold px-1.5 py-0.5 rounded">
              {displayTaskCount}
            </span>
          </button>

          {tasksOpen && (
            <div className="mt-1.5 space-y-1">
              {effectiveTasks.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400">
                  No tasks assigned
                </p>
              ) : (
                effectiveTasks.slice(0, 6).map((task, idx) => {
                  const tid = extractId(task?._id ?? task?.id) || `task-${idx}`;
                  const pid = extractId(task?.ProjectId ?? task?.projectId);
                  const statusMeta = normalizeTaskStatus(
                    task?.Status ?? task?.status
                  );
                  return (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        if (onSelectTask) {
                          onSelectTask(task);
                        } else if (pid) {
                          navigate(`/admin/projects/${pid}/tasks`);
                        }
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-left text-xs text-slate-700 hover:bg-slate-100"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dot}`}
                      />
                      <span className="truncate flex-1">
                        {task?.TaskTitle ?? task?.title ?? "Untitled Task"}
                      </span>
                    </button>
                  );
                })
              )}

              {latestHistory && (
                <div className="mx-2 mt-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2 text-[11px] text-slate-500">
                  <div className="flex items-center gap-1 font-medium text-slate-700">
                    <CheckSquare className="w-3 h-3 text-blue-600 shrink-0" />
                    <span className="truncate">
                      {latestHistory.action ||
                        latestHistory.TaskTitle ||
                        "Recent update"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Projects Tree */}
        <div>
          <button
            type="button"
            onClick={() => setProjectsOpen((o) => !o)}
            className="w-full flex items-center justify-between px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:text-slate-800"
          >
            <span className="flex items-center gap-1.5">
              {projectsOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              Projects
            </span>
            <Link
              to="/admin/projects"
              onClick={(e) => {
                e.stopPropagation();
                setMobileOpen(false);
              }}
              className="text-slate-400 hover:text-slate-700"
              aria-label="Open all projects"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </button>

          {projectsOpen && (
            <div className="mt-1.5 space-y-1">
              {projects.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400">
                  No projects yet
                </p>
              ) : (
                projects.map((proj, idx) => {
                  const pid = extractId(proj?._id ?? proj?.id);
                  const isExpanded = !!expandedProjects[pid];
                  const isActiveProject =
                    (pid && pathname.startsWith(`/admin/projects/${pid}`)) ||
                    (projectId && String(projectId) === String(pid));

                  const subLinks = [
                    {
                      label: "Tasks",
                      path: `/admin/projects/${pid}/tasks`,
                      icon: ListChecks,
                    },
                    {
                      label: "Analytics",
                      path: `/admin/projects/${pid}/analytics`,
                      icon: BarChart3,
                    },
                    {
                      label: "Calendar",
                      path: `/admin/projects/${pid}/calendar`,
                      icon: Calendar,
                    },
                    {
                      label: "Settings",
                      path: `/admin/projects/${pid}/settings`,
                      icon: SlidersHorizontal,
                    },
                  ];

                  return (
                    <div key={pid || `proj-${idx}`} className="space-y-0.5">
                      <div
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium ${
                          isActiveProject
                            ? "bg-slate-100 text-slate-900"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleProjectExpand(pid)}
                          className="p-0.5 text-slate-400 hover:text-slate-700"
                          aria-label={`Toggle ${proj.ProjectName || "project"}`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <Link
                          to={`/admin/projects/${pid}`}
                          onClick={() => setMobileOpen(false)}
                          className="flex items-center gap-2 min-w-0 flex-1"
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${getProjectStatusDot(
                              proj.Status ?? proj.status
                            )}`}
                          />
                          <span className="truncate">
                            {proj.ProjectName ?? proj.name ?? "Project"}
                          </span>
                        </Link>
                      </div>

                      {isExpanded && pid && (
                        <div className="ml-7 space-y-0.5">
                          {subLinks.map((sub) => {
                            const SubIcon = sub.icon;
                            return (
                              <NavLink
                                key={sub.path}
                                to={sub.path}
                                onClick={() => setMobileOpen(false)}
                                className={({ isActive }) =>
                                  `flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs ${
                                    isActive
                                      ? "bg-blue-50 text-blue-700 font-medium"
                                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                  }`
                                }
                              >
                                <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                <span>{sub.label}</span>
                              </NavLink>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile trigger */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-3.5 left-4 z-40 p-2 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-sm"
        aria-label="Open menu"
      >
        <Menu className="w-4 h-4" />
      </button>

      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block fixed top-0 left-0 bottom-0 w-64 z-30">
        {sidebarBody}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Sidebar navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full bg-white z-10 shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};

export default Sidebar;