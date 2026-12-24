import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Moon,
  Plus,
  FolderOpen,
  ChevronDown,
  LogOut,
} from "lucide-react";
import NewProjectForm from "../Admin/NewProjectForm";

const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const API_URL = RAW_API_URL.replace(/\/+$/, "");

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

const normalizeStatus = (status) => {
  const s = String(status || "planning").toLowerCase();
  return s === "on-hold" ? "onhold" : s;
};

const getStatusBadgeClasses = (status) => {
  switch (normalizeStatus(status)) {
    case "active":
      return "bg-emerald-100 text-emerald-700";
    case "completed":
      return "bg-blue-100 text-blue-700";
    case "onhold":
      return "bg-amber-100 text-amber-700";
    case "cancelled":
      return "bg-rose-100 text-rose-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
};

const formatStatusLabel = (status) => {
  const normalized = normalizeStatus(status);
  if (normalized === "onhold") return "ON HOLD";
  return normalized.toUpperCase();
};

const getProgressValue = (project) => {
  const raw = project.progress ?? project.Progress ?? 0;
  const num = Number(raw);
  if (Number.isNaN(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
};

const ProjectManager = ({
  workspaceName = "Spotify Inc",
  onLogout,
  onSelectProject,
}) => {
  const navigate = useNavigate();
  const [navbarSearch, setNavbarSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [projects, setProjects] = useState([]);
  const [assignees, setAssignees] = useState({ managers: [], members: [] });
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState("");
  const [toast, setToast] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const combinedSearch = `${searchQuery} ${navbarSearch}`.trim().toLowerCase();

  useEffect(() => {
    const token = localStorage.getItem("token");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    const fetchProjects = async () => {
      const url = `${API_URL}/api/projects`;
      setLoading(true);
      try {
        const res = await fetch(url, { headers });
        const data = await parseJsonResponse(res, url);
        if (!res.ok) {
          throw new Error(
            data.message || `Failed to load projects (${res.status})`
          );
        }
        const list = Array.isArray(data) ? data : data.projects || [];
        setProjects(list);
        setErrorBanner("");
      } catch (err) {
        setErrorBanner(err?.message || "Could not load projects.");
      } finally {
        setLoading(false);
      }
    };

    const fetchAssignees = async () => {
      const url = `${API_URL}/api/auth/assignees`;
      try {
        const res = await fetch(url, { headers });
        if (!res.ok) return;
        const data = await parseJsonResponse(res, url);
        setAssignees({
          managers: Array.isArray(data.managers) ? data.managers : [],
          members: Array.isArray(data.members) ? data.members : [],
        });
      } catch {
        // Fallback options inside NewProjectForm
      }
    };

    fetchProjects();
    fetchAssignees();
  }, []);

  const handleCreateProject = async (payload) => {
    const url = `${API_URL}/api/projects`;
    const token = localStorage.getItem("token");

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        ProjectName: payload.ProjectName,
        Description: payload.Description,
        Status: normalizeStatus(payload.Status),
        Priority: String(payload.Priority || "medium").toLowerCase(),
        StartDate: payload.StartDate,
        EndDate: payload.EndDate,
        ProjectLead: payload.ProjectLead,
        TeamMember: payload.TeamMember,
      }),
    });

    const data = await parseJsonResponse(res, url);
    if (!res.ok) {
      throw new Error(
        data.message || `Failed to create project (${res.status})`
      );
    }

    const created = data.project || data;
    setProjects((prev) => [created, ...prev]);
    setErrorBanner("");
    setToast(
      `Project "${created.ProjectName || payload.ProjectName}" created.`
    );
    setTimeout(() => setToast(""), 3500);
    return created;
  };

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

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const title = String(project.ProjectName ?? project.name ?? "");
      const desc = String(project.Description ?? project.description ?? "");
      const status = normalizeStatus(project.Status ?? project.status);
      const priority = String(
        project.Priority ?? project.priority ?? "medium"
      ).toLowerCase();

      const matchesSearch =
        !combinedSearch ||
        title.toLowerCase().includes(combinedSearch) ||
        desc.toLowerCase().includes(combinedSearch);

      const matchesStatus =
        statusFilter === "all" || status === normalizeStatus(statusFilter);

      const matchesPriority =
        priorityFilter === "all" || priority === priorityFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [projects, combinedSearch, statusFilter, priorityFilter]);

  return (
    <div className="flex-1 min-h-screen bg-slate-50/40 flex flex-col">
      {/* Top Navbar */}
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={navbarSearch}
            onChange={(e) => setNavbarSearch(e.target.value)}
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
      <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto flex flex-col">
        {toast && (
          <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium px-4 py-2.5 rounded-lg">
            {toast}
          </div>
        )}

        {errorBanner && (
          <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium px-4 py-2.5 rounded-lg">
            {errorBanner}
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Projects</h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage and track your projects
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

        {/* Search & Filters Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-7">
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
            />
          </div>

          <div className="flex items-center gap-3">
            {/* Status Dropdown */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="appearance-none bg-white border border-slate-200 text-slate-700 text-sm font-medium pl-3.5 pr-9 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="all">All Status</option>
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="onhold">On Hold</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Priority Dropdown */}
            <div className="relative">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="appearance-none bg-white border border-slate-200 text-slate-700 text-sm font-medium pl-3.5 pr-9 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="all">All Priority</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Projects List / Loading / Empty State */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[0, 1].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200 rounded-xl p-6 h-48 animate-pulse"
              />
            ))}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mb-5">
              <FolderOpen
                className="w-9 h-9 text-slate-400"
                strokeWidth={1.75}
              />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              No projects found
            </h2>
            <p className="text-sm text-slate-500 mt-1 mb-6">
              Create your first project to get started
            </p>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-5 py-2.5 rounded-lg shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredProjects.map((project, idx) => {
              const id = project._id || project.id || idx;
              const title = project.ProjectName ?? project.name ?? "Untitled";
              const description =
                project.Description ?? project.description ?? "";
              const status = project.Status ?? project.status ?? "planning";
              const priority = String(
                project.Priority ?? project.priority ?? "medium"
              ).toUpperCase();
              const progress = getProgressValue(project);

              return (
                <article
                  key={id}
                  onClick={() => onSelectProject?.(project)}
                  className="bg-white border border-slate-200 rounded-xl p-6 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between min-h-[196px]"
                >
                  <div>
                    <h3 className="text-lg font-semibold text-blue-600 hover:underline leading-snug">
                      {title}
                    </h3>
                    <p className="text-sm text-slate-500 mt-1.5 line-clamp-2">
                      {description}
                    </p>
                  </div>

                  <div className="mt-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`text-[11px] font-semibold tracking-wide px-2.5 py-1 rounded ${getStatusBadgeClasses(
                          status
                        )}`}
                      >
                        {formatStatusLabel(status)}
                      </span>
                      <span className="text-[11px] font-medium tracking-wide text-slate-500">
                        {priority} Priority
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                        <span>Progress</span>
                        <span className="font-medium text-slate-700">
                          {progress}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all duration-300"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <NewProjectForm
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreateProject={handleCreateProject}
        workspaceName={workspaceName}
        managers={assignees.managers}
        members={assignees.members}
      />
    </div>
  );
};

export default ProjectManager
