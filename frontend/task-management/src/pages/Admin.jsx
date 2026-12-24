/* import { Outlet } from "react-router-dom";
import Sidebar from "../Admin/Sidebar";

const Admin = () => {
  return (
    <div className="flex flex-col lg:flex-row min-h-screen bg-slate-50">
      <Sidebar />
      <div className="flex-1 min-w-0">
        <Outlet />
      </div>
    </div>
  );
};

export default Admin; */
import React, { useEffect, useMemo, useState } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import Sidebar from "../Admin/Sidebar";
import { useAuth } from "../context/Authcontext";
import { API_URL, fetchProjectTasks, getAuthHeaders, parseJson } from "../hooks/projectApi.js";

const Admin = () => {
  const navigate = useNavigate();
  const { user, token, loading, logout } = useAuth();

  const [projects, setProjects] = useState([]);
  const [taskCount, setTaskCount] = useState(0);

  useEffect(() => {
    if (loading || !token) return;

    let active = true;
    const headers = getAuthHeaders();

    (async () => {
      try {
        const projUrl = `${API_URL}/api/projects`;
        const projRes = await fetch(projUrl, { headers });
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
          list.map((p) => fetchProjectTasks(p._id || p.id).catch(() => []))
        );
        if (!active) return;

        const assigned = taskLists.flat().filter((t) => {
          const assignee = String(t.assignee ?? t.Assignee ?? "").toLowerCase();
          return assignee === email;
        });
        setTaskCount(assigned.length);
      } catch {
        // Keep current list on transient network error
      }
    })();

    return () => {
      active = false;
    };
  }, [loading, token, user?.email]);

  const workspaceName = useMemo(
    () => user?.workspace || "Spotify Inc",
    [user?.workspace]
  );

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-screen bg-slate-50">
      <Sidebar
        workspaceName={workspaceName}
        taskCount={taskCount}
        projects={projects}
        user={user}
        onLogout={handleLogout}
      />
      <div className="flex-1 min-w-0 flex flex-col">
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

export default Admin;