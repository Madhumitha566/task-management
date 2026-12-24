import React, { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";

const RAW_API_URL = (import.meta.env?.VITE_API_URL || "http://localhost:5000").replace(
  /\/+$/,
  ""
);
const API_BASE = RAW_API_URL.endsWith("/api") ? RAW_API_URL : `${RAW_API_URL}/api`;

const getAuthToken = () => {
  const raw =
    localStorage.getItem("token") ||
    localStorage.getItem("accessToken") ||
    sessionStorage.getItem("token") ||
    sessionStorage.getItem("accessToken") ||
    "";
  const cleaned = String(raw).trim().replace(/^"+|"+$/g, "").replace(/^Bearer\s+/i, "");
  return cleaned === "undefined" || cleaned === "null" ? "" : cleaned;
};

const extractId = (val) => {
  if (!val) return "";
  if (typeof val === "object") return String(val._id || val.id || "");
  return String(val);
};

const MyTasks = () => {
  const outlet = useOutletContext() || {};
  const user = outlet.user;

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    (async () => {
      try {
        setLoading(true);
        setError("");

        const res = await fetch(`${API_BASE}/tasks/mine`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.message || `Failed to load tasks (${res.status})`);
        }

        const list = Array.isArray(data) ? data : data.tasks || [];
        setTasks(list);
      } catch (err) {
        if (err?.name !== "AbortError") {
          setError(err?.message || "Could not load your tasks.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, []);

  const myAssignedTasks = useMemo(() => {
    const userId = extractId(user?._id || user?.id);
    const email = String(user?.email || "").toLowerCase();

    if (!userId && !email) return tasks;

    const direct = tasks.filter((t) => {
      const assigneeId = extractId(t.assignedTo ?? t.assigneeId ?? t.AssigneeId);
      const assigneeEmail = String(t.assignee ?? t.Assignee ?? "").toLowerCase();
      return (userId && assigneeId === userId) || (email && assigneeEmail === email);
    });

    return direct.length > 0 ? direct : tasks;
  }, [tasks, user]);

  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Loading your tasks...</div>;
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Tasks</h1>
        <p className="text-sm text-slate-500 mt-1">
          Tasks assigned to you by an admin
        </p>
      </div>

      {myAssignedTasks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No tasks assigned to you yet.
        </div>
      ) : (
        <div className="space-y-3">
          {myAssignedTasks.map((task, i) => {
            const id = extractId(task?._id ?? task?.id) || `task-${i}`;
            const title = task?.TaskTitle ?? task?.title ?? "Untitled Task";
            const status = String(task?.Status ?? task?.status ?? "todo");
            const priority = String(task?.Priority ?? task?.priority ?? "medium");

            return (
              <div
                key={id}
                className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {title}
                  </p>
                  {task?.Description || task?.description ? (
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                      {task.Description ?? task.description}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 shrink-0 text-xs">
                  <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 font-medium">
                    {status}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 font-medium uppercase">
                    {priority}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyTasks;