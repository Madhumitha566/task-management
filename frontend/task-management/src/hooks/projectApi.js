const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
export const API_URL = RAW_API_URL.replace(/\/+$/, "").replace(/\/api\/auth$/, "");

export const getAuthHeaders = () => {
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("accessToken") ||
    sessionStorage.getItem("token") ||
    sessionStorage.getItem("accessToken") ||
    "";
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const parseJson = async (res, url) => {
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

export const fetchProjectById = async (projectId) => {
  const url = `${API_URL}/api/projects/${projectId}`;
  const res = await fetch(url, { headers: getAuthHeaders() });
  const data = await parseJson(res, url);
  if (!res.ok) throw new Error(data.message || "Failed to load project.");
  return data.project || data;
};

export const fetchProjectTasks = async (projectId) => {
  const url = `${API_URL}/api/projects/${projectId}/tasks`;
  const res = await fetch(url, { headers: getAuthHeaders() });
  const data = await parseJson(res, url);
  if (!res.ok) throw new Error(data.message || "Failed to load tasks.");
  return Array.isArray(data) ? data : data.tasks || [];
};

export const createProjectTask = async (projectId, payload) => {
  const url = `${API_URL}/api/projects/${projectId}/tasks`;
  const res = await fetch(url, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJson(res, url);
  if (!res.ok) throw new Error(data.message || "Failed to create task.");
  return data.task || data;
};

export const updateProjectTask = async (projectId, taskId, payload) => {
  const url = `${API_URL}/api/projects/${projectId}/tasks/${taskId}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJson(res, url);
  if (!res.ok) throw new Error(data.message || "Failed to update task.");
  return data.task || data;
};

export const updateProjectById = async (projectId, payload) => {
  const url = `${API_URL}/api/projects/${projectId}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJson(res, url);
  if (!res.ok) throw new Error(data.message || "Failed to update project.");
  return data.project || data;
};