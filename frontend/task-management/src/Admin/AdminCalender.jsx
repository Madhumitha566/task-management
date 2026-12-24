import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
} from "lucide-react";
import { fetchProjectById, fetchProjectTasks } from "../hooks/projectApi.js";

const PRIORITY_WEIGHT = {
  urgent: 0,
  critical: 0,
  high: 1,
  medium: 2,
  normal: 2,
  low: 3,
};

const getPriorityRank = (task) => {
  const raw =
    task?.priority ?? task?.Priority ?? task?.taskPriority ?? task?.severity;
  if (typeof raw === "number") return raw;
  if (!raw) return 99;
  const key = String(raw).trim().toLowerCase();
  return PRIORITY_WEIGHT[key] ?? 50;
};

const AdminCalendar = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    (async () => {
      const [proj, list] = await Promise.all([
        fetchProjectById(projectId).catch(() => null),
        fetchProjectTasks(projectId).catch(() => []),
      ]);
      if (!active) return;
      setProject(proj);
      setTasks(Array.isArray(list) ? list : []);
    })();
    return () => {
      active = false;
    };
  }, [projectId]);

  const tasksByDate = useMemo(() => {
    const map = {};
    for (const t of tasks) {
      const rawDate = t.dueDate ?? t.DueDate;
      if (!rawDate) continue;
      const key = String(rawDate).slice(0, 10);
      if (!map[key]) map[key] = [];
      map[key].push(t);
    }
    return map;
  }, [tasks]);

  const todayIso = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);

  const days = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(
        d
      ).padStart(2, "0")}`;
      cells.push({ day: d, iso, items: tasksByDate[iso] || [] });
    }
    return cells;
  }, [monthCursor, tasksByDate]);

  const upcomingTasks = useMemo(() => {
    const parsed = tasks
      .map((t) => {
        const raw = t.dueDate ?? t.DueDate;
        const iso = raw ? String(raw).slice(0, 10) : "";
        const priorityLabel = String(
          t.priority ?? t.Priority ?? t.taskPriority ?? ""
        ).trim();
        return {
          task: t,
          iso,
          priorityKey: priorityLabel.toLowerCase(),
          priorityRank: getPriorityRank(t),
        };
      })
      .filter(({ iso }) => iso);

    const byDate = selectedDate
      ? parsed.filter(({ iso }) => iso === selectedDate)
      : (() => {
          const future = parsed.filter(({ iso }) => iso >= todayIso);
          return future.length > 0 ? future : parsed;
        })();

    const byPriority =
      priorityFilter === "all"
        ? byDate
        : byDate.filter(({ priorityKey }) => {
            if (priorityFilter === "high") {
              return ["urgent", "critical", "high"].includes(priorityKey);
            }
            if (priorityFilter === "medium") {
              return ["medium", "normal"].includes(priorityKey);
            }
            return priorityKey === priorityFilter;
          });

    return byPriority
      .sort((a, b) => {
        if (a.priorityRank !== b.priorityRank) {
          return a.priorityRank - b.priorityRank;
        }
        return a.iso.localeCompare(b.iso);
      })
      .slice(0, 8);
  }, [tasks, selectedDate, todayIso, priorityFilter]);

  const monthLabel = monthCursor.toLocaleString("default", {
    month: "long",
    year: "numeric",
  });

  const projectName = project?.ProjectName ?? project?.name ?? "Project";

  const formatShortDate = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    if (!y || !m || !d) return iso;
    return new Date(y, m - 1, d).toLocaleDateString("default", {
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="flex-1 min-h-screen bg-white p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top bar (keeps original light palette & navigation) */}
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
              <h1 className="text-2xl font-bold text-slate-900">Calendar</h1>
              <p className="text-xs text-slate-500">{projectName}</p>
            </div>
          </div>

          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="text-xs font-medium text-blue-700 bg-sky-50 border border-sky-200/70 rounded-lg px-3 py-1.5 hover:bg-sky-100"
            >
              Showing {formatShortDate(selectedDate)} · Reset
            </button>
          )}
        </div>

        {/* Reference layout: Task Calendar (left) + Upcoming Tasks (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <CalendarIcon className="w-5 h-5 text-slate-700" />
                <h2 className="text-lg font-semibold text-slate-900">
                  Task Calendar
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMonthCursor(
                      (d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)
                    )
                  }
                  className="p-1.5 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-semibold text-slate-800 min-w-32 text-center">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMonthCursor(
                      (d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)
                    )
                  }
                  className="p-1.5 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 mb-2 text-center text-xs font-medium text-slate-500">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {days.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-20" />;
                }

                const count = cell.items.length;
                const isSelected = selectedDate === cell.iso;
                const isToday = cell.iso === todayIso;

                const cellClasses = isSelected
                  ? "bg-blue-600 border-blue-600 text-white"
                  : count > 0
                  ? "bg-sky-50 border-sky-200/80 text-slate-900 hover:bg-sky-100/70"
                  : isToday
                  ? "bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200/60"
                  : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50";

                const countClasses = isSelected
                  ? "text-sky-100"
                  : "text-blue-700";

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() =>
                      setSelectedDate((prev) =>
                        prev === cell.iso ? null : cell.iso
                      )
                    }
                    className={`h-20 rounded-lg border px-2 py-2 flex flex-col items-center justify-center transition-colors ${cellClasses}`}
                  >
                    <span className="text-sm font-semibold leading-none">
                      {cell.day}
                    </span>
                    {count > 0 && (
                      <span
                        className={`mt-1.5 text-[11px] font-medium leading-none ${countClasses}`}
                      >
                        {count} {count === 1 ? "task" : "tasks"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="w-5 h-5 text-slate-700 shrink-0" />
                <h2 className="text-lg font-semibold text-slate-900 truncate">
                  {selectedDate
                    ? `Tasks on ${formatShortDate(selectedDate)}`
                    : "Upcoming Tasks"}
                </h2>
              </div>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter upcoming tasks by priority"
                className="text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All priorities</option>
                <option value="high">High / Urgent</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            {upcomingTasks.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No tasks scheduled.
              </p>
            ) : (
              <div className="space-y-3">
                {upcomingTasks.map(({ task, iso }, i) => {
                  const title = task.title ?? task.TaskTitle ?? "Untitled Task";
                  const priority =
                    task.priority ?? task.Priority ?? task.taskPriority;
                  const tag =
                    priority ?? task.type ?? task.Type ?? task.category;

                  return (
                    <div
                      key={task._id || task.id || i}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatShortDate(iso)}
                        </p>
                      </div>
                      {tag && (
                        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide px-2 py-1 rounded bg-sky-50 text-blue-700 border border-sky-200/70">
                          {String(tag)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};

export default AdminCalendar;