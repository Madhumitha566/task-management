import React, { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";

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

const MyProject = () => {
  const outlet = useOutletContext() || {};
  const contextProjects = Array.isArray(outlet.projects) ? outlet.projects : null;

  const [projects, setProjects] = useState(contextProjects || []);
  const [loading, setLoading] = useState(!contextProjects);
  const [error, setError] = useState("");

  useEffect(() => {
    if (contextProjects) {
      setProjects(contextProjects);
      setLoading(false);
      return;
    }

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

        const res = await fetch(`${API_BASE}/projects/mine`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.message || `Failed to load projects (${res.status})`);
        }

        const list = Array.isArray(data) ? data : data.projects || [];
        setProjects(list);
      } catch (err) {
        if (err?.name !== "AbortError") {
          setError(err?.message || "Could not load your projects.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [contextProjects]);

  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Loading your projects...</div>;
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
        <h1 className="text-2xl font-bold text-slate-900">My Projects</h1>
        <p className="text-sm text-slate-500 mt-1">
          Projects assigned to you by an admin
        </p>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No projects assigned to you yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((project, i) => {
            const id = extractId(project?._id ?? project?.id) || `proj-${i}`;
            const name = project?.ProjectName ?? project?.name ?? "Untitled Project";
            const status = String(project?.Status ?? project?.status ?? "active");

            return (
              <Link
                key={id}
                to={`/manager/projects/${id}`}
                className="rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-400 transition-colors block"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 truncate">
                    {name}
                  </h2>
                  <span className="text-xs px-2.5 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                    {status}
                  </span>
                </div>
                {project?.Description || project?.description ? (
                  <p className="text-sm text-slate-500 mt-2 line-clamp-2">
                    {project.Description ?? project.description}
                  </p>
                ) : null}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyProject;