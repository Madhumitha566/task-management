import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Plus, Trash2, X } from "lucide-react";
import {
  createProjectTask,
  fetchProjectById,
  fetchProjectTasks,
  updateProjectTask,
} from "../hooks/projectApi.js";

const normalizeStatus = (s) =>
  String(s || "todo")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

const toBackendStatus = (status) => {
  switch (normalizeStatus(status)) {
    case "done":
    case "completed":
      return "Done";
    case "inprogress":
    case "active":
      return "Inprogress";
    default:
      return "Todo";
  }
};

const toBackendType = (type) => {
  const normalized = String(type || "task").toLowerCase();
  if (normalized === "feature") return "features";
  const allowed = ["task", "improvement", "features", "bug", "other"];
  return allowed.includes(normalized) ? normalized : "task";
};

const toBackendPriority = (priority) => {
  const normalized = String(priority || "medium").toLowerCase();
  const allowed = ["low", "medium", "high", "critical"];
  return allowed.includes(normalized) ? normalized : "medium";
};

const statusBadge = (status) => {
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

const extractEmail = (entry) => {
  if (!entry) return "";
  if (typeof entry === "string") {
    const trimmed = entry.trim();
    const match = trimmed.match(/<([^>]+)>/);
    return (match ? match[1] : trimmed).toLowerCase();
  }
  if (typeof entry === "object") {
    return String(
      entry.email ?? entry.Email ?? entry.managerEmail ?? entry.ManagerEmail ?? ""
    )
      .trim()
      .toLowerCase();
  }
  return "";
};

const getTaskId = (task) => task?._id || task?.id || "";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(
  /\/+$/,
  ""
);

const TasksManager = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [projectEmails, setProjectEmails] = useState({
    managerEmail: "",
    memberEmails: [],
  });
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    type: "features",
    priority: "medium",
    status: "Todo",
    assignee: "",
    dueDate: "",
  });

  useEffect(() => {
    if (!projectId) return;
    let active = true;

    (async () => {
      setLoading(true);
      setError("");
      try {
        const [proj, taskList, emailData] = await Promise.all([
          fetchProjectById(projectId).catch(() => null),
          fetchProjectTasks(projectId).catch(() => []),
          fetch(`${API_BASE}/api/projects/${projectId}/emails`)
            .then((res) => (res.ok ? res.json() : null))
            .catch(() => null),
        ]);
        if (!active) return;
        setProject(proj);
        setTasks(Array.isArray(taskList) ? taskList : []);
        if (emailData) {
          setProjectEmails({
            managerEmail: extractEmail(emailData.managerEmail),
            memberEmails: Array.isArray(emailData.memberEmails)
              ? emailData.memberEmails.map(extractEmail).filter(Boolean)
              : [],
          });
        }
      } catch (err) {
        if (active) setError(err?.message || "Failed to load project tasks.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [projectId]);

  const managerEmail = useMemo(() => {
    if (projectEmails.managerEmail) return projectEmails.managerEmail;
    if (!project) return "";
    const candidates = [
      project.ManagerEmail,
      project.managerEmail,
      project.ProjectManagerEmail,
      project.projectManagerEmail,
      project.ProjectLeadEmail,
      project.LeadEmail,
      project.manager?.email,
      project.Manager?.email,
      project.ProjectManager?.email,
      project.ProjectLead,
    ];

    for (const candidate of candidates) {
      const email = extractEmail(candidate);
      if (email.includes("@")) return email;
    }

    const rawMembers = project.TeamMember ?? project.TeamMembers ?? [];
    if (Array.isArray(rawMembers)) {
      for (const member of rawMembers) {
        if (
          member &&
          typeof member === "object" &&
          /manager|lead/i.test(String(member.role ?? member.Role ?? ""))
        ) {
          const email = extractEmail(member);
          if (email.includes("@")) return email;
        }
      }
    }

    return "";
  }, [project, projectEmails.managerEmail]);

  const members = useMemo(() => {
    const raw =
      projectEmails.memberEmails.length > 0
        ? projectEmails.memberEmails
        : project?.TeamMember ?? project?.TeamMembers ?? [];
    const list = Array.isArray(raw) ? raw : [];
    const normalized = list
      .map((m) => (typeof m === "string" ? m.trim() : extractEmail(m) || m?.name))
      .filter(Boolean);
    return [...new Set([managerEmail, ...normalized].filter(Boolean))];
  }, [project, projectEmails.memberEmails, managerEmail]);

  useEffect(() => {
    if (!managerEmail) return;
    setForm((prev) => (prev.assignee ? prev : { ...prev, assignee: managerEmail }));
  }, [managerEmail]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const s = normalizeStatus(t.status ?? t.Status);
      const type = String(t.type ?? t.Type ?? "features").toLowerCase();
      const prio = String(t.priority ?? t.Priority ?? "medium").toLowerCase();
      const assignee = String(t.assignee ?? t.Assignee ?? "").toLowerCase();

      if (statusFilter !== "all" && s !== normalizeStatus(statusFilter)) {
        return false;
      }
      if (typeFilter !== "all" && type !== typeFilter.toLowerCase()) {
        return false;
      }
      if (priorityFilter !== "all" && prio !== priorityFilter.toLowerCase()) {
        return false;
      }
      if (
        assigneeFilter !== "all" &&
        assignee !== assigneeFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, statusFilter, typeFilter, priorityFilter, assigneeFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    setSaving(true);
    setError("");
    try {
      const title = form.title.trim();
      const assignee = extractEmail(
        form.assignee || managerEmail || members[0] || ""
      );

      const payload = {
        ProjectId: projectId,
        TaskTitle: title,
        title,
        Type: toBackendType(form.type),
        type: toBackendType(form.type),
        Priority: toBackendPriority(form.priority),
        priority: toBackendPriority(form.priority),
        Status: toBackendStatus(form.status),
        status: toBackendStatus(form.status),
        Assignee: assignee,
        assignee,
        ...(form.dueDate
          ? { DueDate: form.dueDate, dueDate: form.dueDate }
          : {}),
      };

      const created = await createProjectTask(projectId, payload);
      const createdTask = created?.task ?? created;
      setTasks((prev) => [createdTask, ...prev]);
      setModalOpen(false);
      setForm({
        title: "",
        type: "features",
        priority: "medium",
        status: "Todo",
        assignee: managerEmail || "",
        dueDate: "",
      });
    } catch (err) {
      setError(err?.message || "Could not create task.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId, nextStatus) => {
    if (!taskId) return;
    setError("");
    const backendStatus = toBackendStatus(nextStatus);
    try {
      const updated = await updateProjectTask(projectId, taskId, {
        Status: backendStatus,
        status: backendStatus,
      });
      const updatedTask = updated?.task ?? updated;
      setTasks((prev) =>
        prev.map((t) => (getTaskId(t) === taskId ? updatedTask : t))
      );
    } catch (err) {
      setError(err?.message || "Could not update task status.");
    }
  };

  const handleDelete = async (taskId) => {
    if (!taskId) {
      setError("Missing task ID; cannot delete.");
      return;
    }
    setError("");
    setDeletingId(taskId);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/api/tasks/${taskId}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || `Delete failed (${res.status}).`);
      }
      setTasks((prev) => prev.filter((t) => getTaskId(t) !== taskId));
    } catch (err) {
      setError(err?.message || "Could not delete task.");
    } finally {
      setDeletingId(null);
    }
  };

  const projectName = project?.ProjectName ?? project?.name ?? "Project";

  return (
    <div className="flex-1 min-h-screen bg-white p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/admin/projects/${projectId}`)}
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Back to project"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Tasks</h1>
              <p className="text-xs text-slate-500">{projectName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({
                ...prev,
                assignee: prev.assignee || managerEmail || "",
              }));
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-2.5 rounded-lg">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm px-3.5 py-2 rounded-lg"
          >
            <option value="all">All Statuses</option>
            <option value="Todo">Todo</option>
            <option value="Inprogress">Inprogress</option>
            <option value="Done">Done</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm px-3.5 py-2 rounded-lg"
          >
            <option value="all">All Types</option>
            <option value="features">Features</option>
            <option value="task">Task</option>
            <option value="improvement">Improvement</option>
            <option value="bug">Bug</option>
            <option value="other">Other</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm px-3.5 py-2 rounded-lg"
          >
            <option value="all">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="bg-white border border-slate-200 text-sm px-3.5 py-2 rounded-lg"
          >
            <option value="all">All Assignees</option>
            {members.map((m) => (
              <option key={m} value={m}>
                {m === managerEmail ? `Manager · ${m}` : m}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Title</th>
                  <th className="py-3.5 px-5">Type</th>
                  <th className="py-3.5 px-5">Priority</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5">Assignee</th>
                  <th className="py-3.5 px-5">Due Date</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Loading tasks...
                    </td>
                  </tr>
                ) : filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      No tasks found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task, idx) => {
                    const taskId = getTaskId(task);
                    const rowKey = taskId || `row-${idx}`;
                    const status = task.Status ?? task.status ?? "Todo";
                    const due = task.DueDate ?? task.dueDate;
                    return (
                      <tr key={rowKey} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5 font-medium text-slate-900">
                          {task.TaskTitle ?? task.title ?? "Untitled Task"}
                        </td>
                        <td className="py-3.5 px-5 capitalize text-slate-600">
                          {task.Type ?? task.type ?? "task"}
                        </td>
                        <td className="py-3.5 px-5 capitalize text-slate-600">
                          {task.Priority ?? task.priority ?? "medium"}
                        </td>
                        <td className="py-3.5 px-5">
                          <select
                            value={toBackendStatus(status)}
                            disabled={!taskId}
                            onChange={(e) =>
                              handleStatusChange(taskId, e.target.value)
                            }
                            className={`text-xs font-semibold px-2.5 py-1 rounded border-0 cursor-pointer ${statusBadge(
                              status
                            )}`}
                          >
                            <option value="Todo">Todo</option>
                            <option value="Inprogress">Inprogress</option>
                            <option value="Done">Done</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-5 text-slate-500">
                          {task.Assignee ??
                            task.assignee ??
                            managerEmail ??
                            "Unassigned"}
                        </td>
                        <td className="py-3.5 px-5 text-slate-500">
                          {due ? String(due).slice(0, 10) : "—"}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(taskId)}
                            disabled={!taskId || deletingId === taskId}
                            aria-label={`Delete ${task.TaskTitle ?? task.title ?? "task"}`}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">New Task</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Type
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, type: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="features">Features</option>
                    <option value="task">Task</option>
                    <option value="improvement">Improvement</option>
                    <option value="bug">Bug</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, priority: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Todo">Todo</option>
                    <option value="Inprogress">Inprogress</option>
                    <option value="Done">Done</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, dueDate: e.target.value }))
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
                  value={form.assignee}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, assignee: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m} value={m}>
                      {m === managerEmail ? `Manager · ${m}` : m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg"
                >
                  {saving ? "Creating..." : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TasksManager