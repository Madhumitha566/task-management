import React, { useEffect, useState } from "react";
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

const getAuthToken = () => {
  const raw =
    localStorage.getItem("token") || sessionStorage.getItem("token") || "";
  return raw && raw !== "undefined" && raw !== "null" ? raw : "";
};

const Sidebar = ({
  workspaceName = "Spotify Inc",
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(true);
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [expandedProjects, setExpandedProjects] = useState({});
  const [fetchedTasks, setFetchedTasks] = useState([]);
  const [statsDisabled, setStatsDisabled] = useState(false);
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

  const effectiveTasks =
    myTasks.length > 0
      ? myTasks
      : fetchedTasks.length > 0
      ? fetchedTasks
      : taskStats.tasksDetails.length > 0
      ? taskStats.tasksDetails
      : taskHistory;

  const displayTaskCount =
    myTasks.length > 0
      ? myTasks.length
      : taskCount ||
        taskStats.counts?.total ||
        fetchedTasks.length ||
        taskHistory.length;

  // Fetch tasks only when parent provides neither taskHistory nor myTasks
  useEffect(() => {
    if (hasExternalTasks) return;

    const controller = new AbortController();

    const loadTasks = async () => {
      const url = `${API_BASE}/tasks`;
      try {
        const token = getAuthToken();
        const res = await fetch(url, {
          signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return;
        const data = await parseJsonResponse(res, url);
        if (controller.signal.aborted) return;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.tasks)
          ? data.tasks
          : [];
        setFetchedTasks(list);
      } catch (err) {
        if (err?.name !== "AbortError") {
          // Ignore background sidebar fetch errors
        }
      }
    };

    loadTasks();
    return () => controller.abort();
  }, [hasExternalTasks]);

  // Fetch task stats once on mount (or when workspace/project scope changes)
  useEffect(() => {
    const token = getAuthToken();
    if (!token || statsDisabled) return;

    const controller = new AbortController();

    const fetchTaskStats = async () => {
      const params = new URLSearchParams();
      const resolvedWorkspaceId =
        workspaceId || localStorage.getItem("workspaceId") || "";
      if (resolvedWorkspaceId) params.set("workspaceId", resolvedWorkspaceId);
      if (projectId) params.set("ProjectId", projectId);

      const query = params.toString();
      const url = `${API_BASE}/tasks/stats${query ? `?${query}` : ""}`;

      try {
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (res.status === 400 || res.status === 404) {
          setStatsDisabled(true);
          return;
        }
        if (!res.ok) return;

        const data = await parseJsonResponse(res, url);
        if (controller.signal.aborted || !data || typeof data !== "object") {
          return;
        }
        setTaskStats({
          counts: data.counts || {
            total: 0,
            inProgress: 0,
            overdue: 0,
            done: 0,
          },
          tasksDetails: Array.isArray(data.tasksDetails)
            ? data.tasksDetails
            : [],
          inProgressTasks: Array.isArray(data.inProgressTasks)
            ? data.inProgressTasks
            : [],
          overdueTasks: Array.isArray(data.overdueTasks)
            ? data.overdueTasks
            : [],
        });
      } catch (err) {
        if (err?.name !== "AbortError") {
          // Ignore background stats fetch errors
        }
      }
    };

    fetchTaskStats();
    return () => controller.abort();
  }, [workspaceId, projectId, statsDisabled]);

  // Reset stats lock when project/workspace scope changes
  useEffect(() => {
    setStatsDisabled(false);
  }, [workspaceId, projectId]);

  // Auto-expand the project whose route is currently active
  useEffect(() => {
    const match = pathname.match(/\/admin\/projects\/([^/]+)/);
    if (match?.[1] && match[1] !== "projects") {
      setProjectsOpen(true);
      setExpandedProjects((prev) => ({ ...prev, [match[1]]: true }));
    }
  }, [pathname]);

  // Close drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Lock body scroll & handle Escape key when mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const toggleProjectArrow = (e, projectId) => {
    e.stopPropagation();
    setExpandedProjects((prev) => ({
      ...prev,
      [projectId]: !prev[projectId],
    }));
  };

  const sidebarContent = (
    <div className="w-64 h-full bg-white border-r border-slate-200 flex flex-col shrink-0">
      {/* Workspace Selector */}
      <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
        <button
          type="button"
          className="flex-1 min-w-0 flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-white font-bold text-sm shrink-0">
              {workspaceInitial}
            </div>
            <div className="text-left truncate">
              <p className="text-sm font-semibold text-slate-900 leading-tight truncate">
                {workspaceName}
              </p>
              <p className="text-xs text-slate-500">
                {workspaceCount}{" "}
                {workspaceCount === 1 ? "workspace" : "workspaces"}
              </p>
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Navigation */}
      <nav className="p-3 space-y-1 overflow-y-auto flex-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {/* My Tasks Section */}
        <div className="pt-3 mt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setTasksOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <CheckSquare className="w-4 h-4 text-slate-600 shrink-0" />
              <span className="font-semibold">My Tasks</span>
              <span className="text-xs font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                {displayTaskCount}
              </span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform ${
                tasksOpen ? "" : "-rotate-90"
              }`}
            />
          </button>

          {tasksOpen && (
            <div className="mt-1 px-2">
              {effectiveTasks.length === 0 ? (
                <p className="px-4 py-1.5 text-xs text-slate-400">
                  No tasks assigned
                </p>
              ) : (
                <ul className="space-y-1">
                  {effectiveTasks.map((task, idx) => {
                    const rawId = extractId(task?._id ?? task?.id);
                    const taskKey = rawId || `task-${idx}`;
                    const title =
                      task?.TaskTitle ?? task?.title ?? "Untitled Task";
                    const { label, dot } = normalizeTaskStatus(
                      task?.Status ?? task?.status
                    );
                    const taskProjectId = extractId(
                      task?.ProjectId ?? task?.projectId
                    );
                    const targetPath = taskProjectId
                      ? `/admin/projects/${taskProjectId}/tasks`
                      : null;

                    const hasHistoryField = Array.isArray(task?.history);
                    const latestHistory = getLatestHistoryEntry(task?.history);

                    const statusText = hasHistoryField
                      ? task.history.length === 0
                        ? "no assign yet"
                        : String(
                            latestHistory?.action ||
                              latestHistory?.type ||
                              label
                          ).toLowerCase()
                      : label;

                    return (
                      <li key={taskKey}>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof onSelectTask === "function") {
                              onSelectTask(task);
                            } else if (targetPath) {
                              navigate(targetPath);
                            }
                            setMobileOpen(false);
                          }}
                          className="w-full flex items-start gap-3 px-3 py-2 rounded-lg text-left hover:bg-slate-50 transition-colors"
                        >
                          <span
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dot}`}
                          />
                          <div className="min-w-0 leading-tight">
                            <p className="text-[13px] font-medium text-slate-800 truncate">
                              {title}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              {statusText}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Projects Section */}
        <div className="pt-3 mt-2">
          <div className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-50 transition-colors">
            <button
              type="button"
              onClick={() => setProjectsOpen((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-500 uppercase"
            >
              <ChevronRight
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  projectsOpen ? "rotate-90" : ""
                }`}
              />
              <span>Projects</span>
            </button>
            <Link
              to="/admin/projects"
              onClick={() => setMobileOpen(false)}
              title="View all projects"
              className="text-slate-400 hover:text-slate-700"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {projectsOpen && (
            <div className="mt-1 space-y-1 px-1.5">
              {projects.length === 0 ? (
                <p className="px-2.5 py-1.5 text-xs text-slate-400">
                  No projects yet
                </p>
              ) : (
                projects.map((project, idx) => {
                  const projId = extractId(project?._id ?? project?.id);
                  const projectKey = projId || `project-${idx}`;
                  const projectTitle =
                    project?.name ??
                    project?.ProjectName ??
                    "Untitled Project";
                  const projectStatus =
                    project?.status ?? project?.Status ?? "active";
                  const dashboardPath = projId
                    ? `/admin/projects/${projId}`
                    : null;
                  const isExpanded = !!expandedProjects[projectKey];
                  const isDashboardActive =
                    dashboardPath && pathname === dashboardPath;

                  const subSections = dashboardPath
                    ? [
                        {
                          key: "tasks",
                          label: "Tasks",
                          path: `${dashboardPath}/tasks`,
                          icon: ListChecks,
                        },
                        {
                          key: "analytics",
                          label: "Analytics",
                          path: `${dashboardPath}/analytics`,
                          icon: BarChart3,
                        },
                        {
                          key: "calendar",
                          label: "Calendar",
                          path: `${dashboardPath}/calendar`,
                          icon: Calendar,
                        },
                        {
                          key: "settings",
                          label: "Settings",
                          path: `${dashboardPath}/settings`,
                          icon: SlidersHorizontal,
                        },
                      ]
                    : [];

                  return (
                    <div key={projectKey} className="space-y-0.5">
                      <div
                        className={`flex items-center gap-1 rounded-lg transition-colors ${
                          isDashboardActive
                            ? "bg-sky-100/80 text-blue-700"
                            : "hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => toggleProjectArrow(e, projectKey)}
                          aria-label={`Toggle ${projectTitle} sections`}
                          aria-expanded={isExpanded}
                          disabled={!dashboardPath}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 shrink-0 disabled:opacity-40"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={!dashboardPath}
                          onClick={() => {
                            if (!dashboardPath) return;
                            navigate(dashboardPath);
                            setMobileOpen(false);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-2 py-1.5 pr-2 text-left text-xs font-medium disabled:cursor-default"
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${getProjectStatusDot(
                              projectStatus
                            )}`}
                          />
                          <span className="truncate">{projectTitle}</span>
                        </button>
                      </div>

                      {isExpanded && subSections.length > 0 && (
                        <div className="pl-7 pr-1 space-y-0.5">
                          {subSections.map((sec) => {
                            const SecIcon = sec.icon;
                            const isSecActive = pathname === sec.path;
                            return (
                              <Link
                                key={sec.key}
                                to={sec.path}
                                onClick={() => setMobileOpen(false)}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                  isSecActive
                                    ? "bg-sky-100 text-blue-700 font-medium"
                                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                }`}
                              >
                                <SecIcon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{sec.label}</span>
                              </Link>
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
      </nav>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open sidebar"
          className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center text-white font-bold text-xs shrink-0">
            {workspaceInitial}
          </div>
          <span className="text-sm font-semibold text-slate-900 truncate">
            {workspaceName}
          </span>
        </div>

        <div className="w-9" aria-hidden="true" />
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full max-w-[80vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      <aside className="hidden lg:block sticky top-0 h-screen shrink-0">
        {sidebarContent}
      </aside>
    </>
  );
};

export default Sidebar;