import { useEffect, useState } from "react";
import { useAuth } from "../context/Authcontext";
import { API_URL, parseJson } from "../hooks/projectApi.js";

function extractList(data, keys) {
  if (Array.isArray(data)) return data;
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data?.[key])) return data.data[key];
  }
  return [];
}

function getId(val) {
  if (!val) return "";
  if (typeof val === "object") return String(val.id ?? val._id ?? "");
  return String(val);
}

function belongsToUser(item, userId) {
  const uid = String(userId ?? "");
  if (!uid) return true;

  const singleCandidates = [
    item?.userId,
    item?.user_id,
    item?.assigneeId,
    item?.assignee_id,
    item?.assignedTo,
    item?.assigned_to,
    item?.memberId,
    item?.member_id,
    item?.ownerId,
    item?.owner_id,
    getId(item?.assignee),
    getId(item?.user),
  ].filter(Boolean);

  const hasMembersArray = Array.isArray(item?.members);
  const hasAssigneesArray = Array.isArray(item?.assignees);

  // If the API returned items without any ownership/assignment fields, keep them
  if (singleCandidates.length === 0 && !hasMembersArray && !hasAssigneesArray) {
    return true;
  }

  if (singleCandidates.some((id) => String(id) === uid)) return true;

  if (
    hasMembersArray &&
    item.members.some((m) => getId(m) === uid)
  ) {
    return true;
  }

  if (
    hasAssigneesArray &&
    item.assignees.some((a) => getId(a) === uid)
  ) {
    return true;
  }

  return false;
}

function getAuthToken(contextToken) {
  if (contextToken) return contextToken;
  for (const key of ["token", "accessToken"]) {
    const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
    if (raw) {
      const cleaned = raw.trim().replace(/^"+|"+$/g, "");
      if (cleaned && cleaned !== "null" && cleaned !== "undefined") {
        return cleaned.startsWith("Bearer ") ? cleaned.slice(7).trim() : cleaned;
      }
    }
  }
  return "";
}

async function fetchApi(path, token, signal) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_URL}/api${normalizedPath}`;
  const res = await fetch(url, {
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const data = await parseJson(res, url);
  if (!res.ok) {
    const err = new Error(data?.message || `${normalizedPath} failed (${res.status}).`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export default function Member() {
  const { authFetch, token, logout } = useAuth();
  const [profile, setProfile] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    (async () => {
      try {
        const activeToken = getAuthToken(token);

        const [meRes, projectsRes, tasksRes] = await Promise.allSettled([
          authFetch("/me", { signal: controller.signal }),
          fetchApi("/projects", activeToken, controller.signal),
          fetchApi("/tasks", activeToken, controller.signal),
        ]);

        if (!active || controller.signal.aborted) return;

        const errors = [];
        let currentUser = null;

        if (meRes.status === "fulfilled") {
          const meData = meRes.value;
          currentUser = meData?.user ?? meData?.data?.user ?? null;
          setProfile(currentUser);
        } else {
          errors.push(meRes.reason?.message || "Failed to load profile.");
        }

        const currentUserId = currentUser?.id ?? currentUser?._id;

        if (projectsRes.status === "fulfilled") {
          const allProjects = extractList(projectsRes.value, ["projects", "items", "data"]);
          setProjects(allProjects.filter((p) => belongsToUser(p, currentUserId)));
        } else {
          errors.push(projectsRes.reason?.message || "Failed to load projects.");
        }

        if (tasksRes.status === "fulfilled") {
          const allTasks = extractList(tasksRes.value, ["tasks", "items", "data"]);
          setTasks(allTasks.filter((t) => belongsToUser(t, currentUserId)));
        } else {
          errors.push(tasksRes.reason?.message || "Failed to load tasks.");
        }

        if (errors.length > 0) {
          setError(errors.join(" • "));
        }
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [authFetch, token]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
          <h2 className="font-semibold">Member</h2>
          <button
            onClick={logout}
            className="text-sm px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 cursor-pointer"
          >
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <>
            <section className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="font-semibold mb-2">Profile</h3>
              {profile ? (
                <div className="text-sm space-y-1">
                  <p><span className="text-slate-500">Name:</span> {profile.name}</p>
                  <p><span className="text-slate-500">Email:</span> {profile.email}</p>
                  <p><span className="text-slate-500">Role:</span> {profile.role}</p>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No profile found.</p>
              )}
            </section>

            <section className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="font-semibold mb-3">My Projects</h3>
              {projects.length === 0 ? (
                <p className="text-sm text-slate-500">No projects.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {projects.map((project) => (
                    <li key={project.id ?? project._id} className="py-2.5">
                      <p className="font-medium">{project.name || project.title}</p>
                      {project.description && (
                        <p className="text-slate-500 text-xs mt-0.5">{project.description}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="font-semibold mb-3">My Tasks</h3>
              {tasks.length === 0 ? (
                <p className="text-sm text-slate-500">No tasks.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {tasks.map((task) => (
                    <li key={task.id ?? task._id} className="py-2.5 flex items-center justify-between gap-3">
                      <span>{task.title || task.name}</span>
                      {task.status && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                          {task.status.replace("_", " ")}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}