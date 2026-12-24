import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Zap,
  ListChecks,
  Calendar as CalendarIcon,
  BarChart3,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import {
  createProjectTask,
  fetchProjectById,
  fetchProjectTasks,
  updateProjectTask,
} from "../hooks/projectApi.js";

const normalizeStatus = (s) =>
  String(s || "todo").toLowerCase().replace(/[\s_-]+/g, "");

const getStatusBadgeStyle = (status) => {
  switch (normalizeStatus(status)) {
    case "completed":
    case "done":
      return "bg-emerald-100 text-emerald-700";
    case "inprogress":
    case "active":
      return "bg-amber-100 text-amber-700";
    case "blocked":
      return "bg-rose-100 text-rose-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
};

const getProjectStatusBadge = (status) => {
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

const ProjectDetails = ({
  project: externalProject,
  onBack,
  basePath = "/admin",
}) => {
  const navigate = useNavigate();
  const { projectId } = useParams();

  const [project, setProject] = useState(externalProject || null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState("");
  const [toast, setToast] = useState("");

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");

  // New Task Modal
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [submittingTask, setSubmittingTask] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: "",
    type: "feature",
    priority: "medium",
    status: "todo",
    assignee: "",
    dueDate: "",
  });

  useEffect(() => {
    if (externalProject) {
      setProject(externalProject);
    }
  }, [externalProject]);

  useEffect(() => {
    if (!projectId) return;
    let active = true;

    const loadData = async () => {
      setLoading(true);
      setErrorBanner("");
      try {
        const [projData, taskList] = await Promise.all([
          externalProject
            ? Promise.resolve(externalProject)
            : fetchProjectById(projectId),
          fetchProjectTasks(projectId).catch(() => []),
        ]);
        if (!active) return;
        setProject(projData);
        setTasks(taskList);
      } catch (err) {
        if (!active) return;
        setErrorBanner(err?.message || "Could not load project details.");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadData();
    return () => {
      active = false;
    };
  }, [projectId, externalProject]);

  const teamMembers = useMemo(() => {
    const raw = project?.TeamMember ?? project?.TeamMembers ?? [];
    const list = Array.isArray(raw) ? raw : [];
    const lead = project?.ProjectLead;
    return [...new Set([lead, ...list].filter(Boolean))];
  }, [project]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) =>
      ["completed", "done"].includes(normalizeStatus(t.status ?? t.Status))
    ).length;
    const inProgress = tasks.filter((t) =>
      ["inprogress", "active"].includes(normalizeStatus(t.status ?? t.Status))
    ).length;
    const membersCount = Math.max(teamMembers.length, project ? 1 : 0);
    return { total, completed, inProgress, membersCount };
  }, [tasks, teamMembers, project]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const status = normalizeStatus(task.status ?? task.Status);
      const type = String(task.type ?? task.Type ?? "feature").toLowerCase();
      const priority = String(
        task.priority ?? task.Priority ?? "medium"
      ).toLowerCase();
      const assignee = String(
        task.assignee ?? task.Assignee ?? ""
      ).toLowerCase();

      if (statusFilter !== "all" && status !== normalizeStatus(statusFilter)) {
        return false;
      }
      if (typeFilter !== "all" && type !== typeFilter.toLowerCase()) {
        return false;
      }
      if (priorityFilter !== "all" && priority !== priorityFilter.toLowerCase()) {
        return false;
      }
      if (assigneeFilter !== "all" && assignee !== assigneeFilter.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [tasks, statusFilter, typeFilter, priorityFilter, assigneeFilter]);

  const handleBack = () => {
    if (onBack) return onBack();
    navigate(`${basePath}/projects`);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;

    setSubmittingTask(true);
    setErrorBanner("");
    try {
      const created = await createProjectTask(projectId, {
        title: taskForm.title.trim(),
        type: taskForm.type,
        priority: taskForm.priority,
        status: taskForm.status,
        assignee: taskForm.assignee || undefined,
        dueDate: taskForm.dueDate || undefined,
      });
      setTasks((prev) => [created, ...prev]);
      setIsTaskModalOpen(false);
      setTaskForm({
        title: "",
        type: "feature",
        priority: "medium",
        status: "todo",
        assignee: "",
        dueDate: "",
      });
      setToast("Task created.");
      setTimeout(() => setToast(""), 3000);
    } catch (err) {
      setErrorBanner(err?.message || "Could not create task.");
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleTaskStatusChange = async (taskId, nextStatus) => {
    try {
      const updated = await updateProjectTask(projectId, taskId, {
        status: nextStatus,
      });
      setTasks((prev) =>
        prev.map((t) => ((t._id || t.id) === taskId ? updated : t))
      );
    } catch (err) {
      setErrorBanner(err?.message || "Could not update task status.");
    }
  };

  const title =
    project?.ProjectName ?? project?.name ?? "Untitled Project";
  const rawStatus = String(project?.Status ?? project?.status ?? "active");
  const statusLabel =
    normalizeStatus(rawStatus) === "onhold"
      ? "ON HOLD"
      : rawStatus.toUpperCase();

  const navTabs = [
    {
      id: "tasks",
      label: "Tasks",
      icon: ListChecks,
      to: `${basePath}/projects/${projectId}/tasks`,
      active: false,
    },
    {
      id: "calendar",
      label: "Calendar",
      icon: CalendarIcon,
      to: `${basePath}/projects/${projectId}/calendar`,
      active: false,
    },
    {
      id: "analytics",
      label: "Analytics",
      icon: BarChart3,
      to: `${basePath}/projects/${projectId}/analytics`,
      active: false,
    },
    {
      id: "settings",
      label: "Settings",
      icon: SettingsIcon,
      to: `${basePath}/projects/${projectId}/settings`,
      active: false,
    },
  ];

  return (
    <div className="flex-1 min-h-screen bg-white p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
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

        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back to projects"
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
            <span
              className={`text-[11px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded ${getProjectStatusBadge(
                rawStatus
              )}`}
            >
              {statusLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsTaskModalOpen(true)}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Tasks</span>
              <Zap className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2">
              {stats.total}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Completed</span>
              <Zap className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-2xl font-bold text-emerald-600 mt-2">
              {stats.completed}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>In Progress</span>
              <Zap className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-bold text-amber-600 mt-2">
              {stats.inProgress}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Team Members</span>
              <Zap className="w-4 h-4 text-blue-500" />
            </div>
            <p className="text-2xl font-bold text-blue-600 mt-2">
              {stats.membersCount}
            </p>
          </div>
        </div>

        {/* Sub-navigation Links to Dedicated Routes */}
        <div className="inline-flex items-center bg-slate-50 border border-slate-200 rounded-xl p-1 gap-1">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.to)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900 transition-colors"
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm text-slate-700 px-3.5 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="inprogress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="blocked">Blocked</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm text-slate-700 px-3.5 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Types</option>
            <option value="feature">Feature</option>
            <option value="bug">Bug</option>
            <option value="task">Task</option>
            <option value="improvement">Improvement</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm text-slate-700 px-3.5 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm text-slate-700 px-3.5 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Assignees</option>
            {teamMembers.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </select>
        </div>

        {/* Tasks Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5 w-10">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-600" />
                  </th>
                  <th className="py-3.5 px-5">Title</th>
                  <th className="py-3.5 px-5">Type</th>
                  <th className="py-3.5 px-5">Priority</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5">Assignee</th>
                  <th className="py-3.5 px-5">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-14 px-6 text-center text-slate-400"
                    >
                      Loading tasks...
                    </td>
                  </tr>
                ) : filteredTasks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-16 px-6 text-center text-slate-500"
                    >
                      No tasks found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task, idx) => {
                    const id = task._id || task.id || String(idx);
                    const taskStatus = task.status ?? task.Status ?? "todo";
                    const due = task.dueDate ?? task.DueDate;
                    return (
                      <tr key={id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-600" />
                        </td>
                        <td className="py-3.5 px-5 font-medium text-slate-900">
                          {task.title ?? task.TaskTitle}
                        </td>
                        <td className="py-3.5 px-5 capitalize text-slate-600">
                          {task.type ?? task.Type ?? "feature"}
                        </td>
                        <td className="py-3.5 px-5 capitalize text-slate-600">
                          {task.priority ?? task.Priority ?? "medium"}
                        </td>
                        <td className="py-3.5 px-5">
                          <select
                            value={normalizeStatus(taskStatus)}
                            onChange={(e) =>
                              handleTaskStatusChange(id, e.target.value)
                            }
                            className={`text-xs font-semibold px-2.5 py-1 rounded border-0 cursor-pointer ${getStatusBadgeStyle(
                              taskStatus
                            )}`}
                          >
                            <option value="todo">To Do</option>
                            <option value="inprogress">In Progress</option>
                            <option value="completed">Completed</option>
                            <option value="blocked">Blocked</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-5 text-slate-500">
                          {task.assignee ?? task.Assignee ?? "Unassigned"}
                        </td>
                        <td className="py-3.5 px-5 text-slate-500">
                          {due ? String(due).slice(0, 10) : "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* New Task Modal */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">New Task</h2>
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={taskForm.title}
                  onChange={(e) =>
                    setTaskForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="Implement audio player UI"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Type
                  </label>
                  <select
                    value={taskForm.type}
                    onChange={(e) =>
                      setTaskForm((p) => ({ ...p, type: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="feature">Feature</option>
                    <option value="bug">Bug</option>
                    <option value="task">Task</option>
                    <option value="improvement">Improvement</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={taskForm.priority}
                    onChange={(e) =>
                      setTaskForm((p) => ({ ...p, priority: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={taskForm.status}
                    onChange={(e) =>
                      setTaskForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="todo">To Do</option>
                    <option value="inprogress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={taskForm.dueDate}
                    onChange={(e) =>
                      setTaskForm((p) => ({ ...p, dueDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assignee
                </label>
                <select
                  value={taskForm.assignee}
                  onChange={(e) =>
                    setTaskForm((p) => ({ ...p, assignee: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Unassigned</option>
                  {teamMembers.map((email) => (
                    <option key={email} value={email}>
                      {email}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTask}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg"
                >
                  {submittingTask ? "Creating..." : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectDetails;