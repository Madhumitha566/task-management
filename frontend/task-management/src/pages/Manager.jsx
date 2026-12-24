import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import SidebarManager from "../Manager/SidebarManager.jsx";
import { useAuth } from "../context/Authcontext.jsx";
import {
  API_URL,
  fetchProjectTasks,
  getAuthHeaders,
  parseJson,
} from "../hooks/projectApi.js";

const sanitizeToken = (raw) => {
  if (!raw) return "";
  const trimmed = String(raw).trim().replace(/^"+|"+$/g, "");
  if (!trimmed || trimmed === "undefined" || trimmed === "null") return "";
  return trimmed.startsWith("Bearer ") ? trimmed.slice(7).trim() : trimmed;
};

const Manager = () => {
  const navigate = useNavigate();
  const { user, token, loading, logout } = useAuth();

  const [projects, setProjects] = useState([]);
  const [taskCount, setTaskCount] = useState(0);
  const loggingOutRef = useRef(false);

  const activeToken = useMemo(() => sanitizeToken(token), [token]);

  const handleLogout = useCallback(() => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;

    logout?.();
    navigate("/login", { replace: true });

    queueMicrotask(() => {
      loggingOutRef.current = false;
    });
  }, [logout, navigate]);

  useEffect(() => {
    if (loading || !activeToken) return;

    let active = true;
    const controller = new AbortController();
    const baseHeaders = getAuthHeaders?.() || {};
    const headers = {
      ...baseHeaders,
      Authorization: `Bearer ${activeToken}`,
    };

    (async () => {
      try {
        const projUrl = `${API_URL}/api/projects`;
        const projRes = await fetch(projUrl, {
          headers,
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (projRes.status === 401) {
          if (active) handleLogout();
          return;
        }

        if (!projRes.ok) return;

        const projData = await parseJson(projRes, projUrl);
        const list = Array.isArray(projData) ? projData : projData.projects || [];
        if (!active) return;
        setProjects(list);

        const email = String(user?.email || "").toLowerCase();
        if (!email || list.length === 0) {
          if (active) setTaskCount(0);
          return;
        }

        const taskLists = await Promise.all(
          list.map((p) =>
            fetchProjectTasks(p._id || p.id, { token: activeToken }).catch(
              (err) => {
                if (err?.status === 401 && active) handleLogout();
                return [];
              }
            )
          )
        );
        if (!active) return;

        const assigned = taskLists.flat().filter((t) => {
          const assignee = String(t.assignee ?? t.Assignee ?? "").toLowerCase();
          return assignee === email;
        });
        setTaskCount(assigned.length);
      } catch (err) {
        if (err?.name !== "AbortError") {
          // Keep current list on transient network error
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [loading, activeToken, user?.email, handleLogout]);

  const workspaceName = useMemo(
    () => user?.workspace || "Spotify Inc",
    [user?.workspace]
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!activeToken) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50">
      <SidebarManager
        workspaceName={workspaceName}
        taskCount={taskCount}
        projects={projects}
        user={user}
        onLogout={handleLogout}
      />
      <div className="lg:pl-64 min-w-0 flex-1 flex flex-col min-h-screen">
        <Outlet
          context={{
            user,
            projects,
            setProjects,
            taskCount,
            onLogout: handleLogout,
          }}
        />
      </div>
    </div>
  );
};

export default Manager;