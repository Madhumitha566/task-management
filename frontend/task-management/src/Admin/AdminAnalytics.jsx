import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { fetchProjectById, fetchProjectTasks } from "../hooks/projectApi.js";

const normalizeStatus = (s) =>
  String(s || "todo")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

const normalizeType = (t) => {
  const v = String(t || "task")
    .trim()
    .toLowerCase();
  if (v === "feature" || v === "features") return "FEATURE";
  if (v === "improvement" || v === "enhancement") return "IMPROVEMENT";
  if (v === "bug" || v === "fix") return "BUG";
  return "TASK";
};

const TYPE_COLORS = {
  TASK: "#2563eb",
  FEATURE: "#10b981",
  IMPROVEMENT: "#f59e0b",
  BUG: "#ef4444",
};

const polarToCartesian = (cx, cy, r, angleDeg) => {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
};

const describePieSlice = (cx, cy, r, startAngle, endAngle) => {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? "1" : "0";
  return [
    "M",
    cx,
    cy,
    "L",
    start.x,
    start.y,
    "A",
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    "Z",
  ].join(" ");
};

const StatusBarChart = ({ counts }) => {
  const bars = [
    { key: "todo", label: "TODO", value: counts.todo, fill: "#2563eb" },
    {
      key: "inprogress",
      label: "IN PROGRESS",
      value: counts.inprogress,
      fill: "#f59e0b",
    },
    { key: "blocked", label: "BLOCKED", value: counts.blocked, fill: "#ef4444" },
    { key: "done", label: "DONE", value: counts.done, fill: "#10b981" },
  ];

  const maxVal = Math.max(1, ...bars.map((b) => b.value));
  const ticks = [0, maxVal * 0.25, maxVal * 0.5, maxVal * 0.75, maxVal];

  const width = 560;
  const height = 280;
  const pad = { top: 20, right: 20, bottom: 44, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const slotW = plotW / bars.length;
  const barW = Math.min(88, slotW * 0.6);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-900">
          Tasks by Status
        </h2>
        <span className="text-xs text-slate-500">Bar Chart</span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-64">
        {ticks.map((t, i) => {
          const y = pad.top + plotH - (t / maxVal) * plotH;
          const label = Number.isInteger(t)
            ? String(t)
            : t.toFixed(2).replace(/\.?0+$/, "");
          return (
            <g key={i}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke={i === 0 ? "#cbd5e1" : "#e2e8f0"}
                strokeWidth="1"
              />
              <text
                x={pad.left - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[11px]"
              >
                {label}
              </text>
            </g>
          );
        })}

        <line
          x1={pad.left}
          y1={pad.top}
          x2={pad.left}
          y2={pad.top + plotH}
          stroke="#cbd5e1"
          strokeWidth="1"
        />

        {bars.map((b, i) => {
          const h = (b.value / maxVal) * plotH;
          const x = pad.left + i * slotW + (slotW - barW) / 2;
          const y = pad.top + plotH - h;
          return (
            <g key={b.key}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(0, h)}
                rx="6"
                fill={b.fill}
              />
              <text
                x={x + barW / 2}
                y={Math.max(pad.top + 12, y - 6)}
                textAnchor="middle"
                className="fill-slate-900 text-[11px] font-semibold"
              >
                {b.value}
              </text>
              <text
                x={x + barW / 2}
                y={height - 14}
                textAnchor="middle"
                className="fill-slate-600 text-[11px] font-medium"
              >
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const TypePieChart = ({ types }) => {
  const entries = Object.entries(types).filter(([, count]) => count > 0);
  const total = entries.reduce((sum, [, c]) => sum + c, 0);

  const width = 560;
  const height = 280;
  const cx = width / 2;
  const cy = height / 2 + 4;
  const r = 76;

  let currentAngle = 0;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-900">
          Tasks by Type
        </h2>
        <span className="text-xs text-slate-500">Pie Chart</span>
      </div>

      {total === 0 ? (
        <div className="h-64 flex items-center justify-center text-sm text-slate-400">
          No task types recorded
        </div>
      ) : (
        <>
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56">
            {entries.map(([type, count]) => {
              const sliceAngle = (count / total) * 360;
              const startAngle = currentAngle;
              const endAngle = currentAngle + sliceAngle;
              const midAngle = startAngle + sliceAngle / 2;
              currentAngle = endAngle;

              const color = TYPE_COLORS[type] || "#2563eb";
              const isFullCircle = entries.length === 1 || sliceAngle >= 359.99;

              const edgePt = polarToCartesian(cx, cy, r, midAngle);
              const elbowPt = polarToCartesian(cx, cy, r + 16, midAngle);
              const isRight = midAngle <= 180;
              const labelX = isRight
                ? Math.min(width - 12, elbowPt.x + 14)
                : Math.max(12, elbowPt.x - 14);
              const pct = Math.round((count / total) * 100);

              return (
                <g key={type}>
                  {isFullCircle ? (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={color}
                      stroke="#ffffff"
                      strokeWidth="2.5"
                    />
                  ) : (
                    <path
                      d={describePieSlice(cx, cy, r, startAngle, endAngle)}
                      fill={color}
                      stroke="#ffffff"
                      strokeWidth="2.5"
                    />
                  )}

                  {!isFullCircle && (
                    <>
                      <polyline
                        points={`${edgePt.x},${edgePt.y} ${elbowPt.x},${elbowPt.y} ${labelX},${elbowPt.y}`}
                        fill="none"
                        stroke={color}
                        strokeWidth="1.5"
                      />
                      <text
                        x={labelX + (isRight ? 6 : -6)}
                        y={elbowPt.y + 4}
                        textAnchor={isRight ? "start" : "end"}
                        fill={color}
                        className="text-[11px] font-semibold"
                      >
                        {type}: {count} ({pct}%)
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>

          <div className="flex flex-wrap items-center justify-center gap-4 mt-2">
            {entries.map(([type, count]) => (
              <div
                key={type}
                className="inline-flex items-center gap-1.5 text-xs text-slate-600"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: TYPE_COLORS[type] || "#2563eb" }}
                />
                <span>
                  {type}: {count}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const AdminAnalytics = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    (async () => {
      setLoading(true);
      const [proj, list] = await Promise.all([
        fetchProjectById(projectId).catch(() => null),
        fetchProjectTasks(projectId).catch(() => []),
      ]);
      if (!active) return;
      setProject(proj);
      setTasks(Array.isArray(list) ? list : list?.tasks || []);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [projectId]);

  const breakdown = useMemo(() => {
    const counts = { todo: 0, inprogress: 0, blocked: 0, done: 0 };
    const priorities = { high: 0, medium: 0, low: 0 };
    const types = { TASK: 0, FEATURE: 0, IMPROVEMENT: 0, BUG: 0 };

    for (const t of tasks) {
      const s = normalizeStatus(t.status ?? t.Status);
      if (s === "done" || s === "completed") counts.done += 1;
      else if (s === "inprogress" || s === "active") counts.inprogress += 1;
      else if (s === "blocked") counts.blocked += 1;
      else counts.todo += 1;

      const p = String(t.priority ?? t.Priority ?? "medium").toLowerCase();
      if (p in priorities) priorities[p] += 1;

      const typeKey = normalizeType(t.type ?? t.Type ?? t.taskType);
      types[typeKey] = (types[typeKey] || 0) + 1;
    }

    const total = tasks.length;
    const completionRate = total ? Math.round((counts.done / total) * 100) : 0;
    return { counts, priorities, types, total, completionRate };
  }, [tasks]);

  const projectName = project?.ProjectName ?? project?.name ?? "Project";

  return (
    <div className="flex-1 min-h-screen bg-white text-slate-900 p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/admin/projects/${projectId}`)}
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="Back to project"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Analytics
              </h1>
              <p className="text-xs text-slate-500">{projectName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(`/admin/projects/${projectId}/tasks`)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            View Tasks
          </button>
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Loading analytics...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Total Tasks
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {breakdown.total}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Completion Rate
                </p>
                <p className="text-2xl font-bold text-emerald-600 mt-2">
                  {breakdown.completionRate}%
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  In Progress
                </p>
                <p className="text-2xl font-bold text-amber-600 mt-2">
                  {breakdown.counts.inprogress}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Blocked
                </p>
                <p className="text-2xl font-bold text-rose-600 mt-2">
                  {breakdown.counts.blocked}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <StatusBarChart counts={breakdown.counts} />
              <TypePieChart types={breakdown.types} />
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <h2 className="text-base font-semibold text-slate-900">
                Tasks by Priority
              </h2>
              {[
                ["High", breakdown.priorities.high, "bg-rose-500", "text-rose-600"],
                ["Medium", breakdown.priorities.medium, "bg-blue-600", "text-blue-600"],
                ["Low", breakdown.priorities.low, "bg-slate-400", "text-slate-500"],
              ].map(([label, value, barClass, arrowClass]) => {
                const pct = breakdown.total
                  ? Math.round((value / breakdown.total) * 100)
                  : 0;
                return (
                  <div key={label} className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="inline-flex items-center gap-2 text-slate-800 font-medium">
                        <span className={arrowClass}>→</span>
                        {label}
                      </span>
                      <span className="inline-flex items-center gap-2.5 text-slate-600">
                        <span>{value} tasks</span>
                        <span className="px-2 py-0.5 text-xs rounded-md border border-slate-200 bg-white text-slate-700">
                          {pct}%
                        </span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barClass} transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminAnalytics;