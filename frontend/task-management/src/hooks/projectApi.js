/* const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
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
}; */
const RAW_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const API_URL = RAW_API_URL
  .replace(/\/+$/, "")
  .replace(/\/api\/auth$/, "")
  .replace(/\/api$/, "");

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

const createHttpError = (message, status, data) => {
  const err = new Error(message);
  err.status = status;
  err.data = data;
  return err;
};

const cleanToken = (raw) => {
  if (!raw) return "";
  const trimmed = String(raw).trim().replace(/^"+|"+$/g, "");
  if (!trimmed || trimmed === "undefined" || trimmed === "null") return "";
  return trimmed.startsWith("Bearer ") ? trimmed.slice(7).trim() : trimmed;
};

const readStoredToken = () => {
  const candidates = [
    localStorage.getItem("token"),
    localStorage.getItem("accessToken"),
    sessionStorage.getItem("token"),
    sessionStorage.getItem("accessToken"),
  ];
  for (const raw of candidates) {
    const token = cleanToken(raw);
    if (token) return token;
  }
  return "";
};

export const getAuthHeaders = (overrideToken = "") => {
  const token = cleanToken(overrideToken) || readStoredToken();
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
    throw createHttpError(
      `Expected JSON from ${url} (status ${res.status}), got: ${raw.slice(0, 120)}`,
      res.status
    );
  }
};

const requestJson = async (path, options = {}, fallbackMessage) => {
  const {
    token,
    credentials = "same-origin",
    headers: customHeaders,
    ...rest
  } = options;
  const url = `${API_URL}${path}`;

  const res = await fetch(url, {
    credentials,
    ...rest,
    headers: {
      ...getAuthHeaders(token),
      ...(customHeaders || {}),
    },
  });

  const data = await parseJson(res, url);
  if (!res.ok) {
    throw createHttpError(
      data?.message || fallbackMessage || `Request failed (${res.status})`,
      res.status,
      data
    );
  }
  return data;
};

const requireId = (value, label) => {
  const id = String(value || "").trim();
  if (!OBJECT_ID_REGEX.test(id)) {
    throw createHttpError(`Invalid ${label}: "${id}".`, 400);
  }
  return encodeURIComponent(id);
};

export const fetchProjectById = async (projectId, options = {}) => {
  const pid = requireId(projectId, "projectId");
  const data = await requestJson(
    `/api/projects/${pid}`,
    { method: "GET", ...options },
    "Failed to load project."
  );
  return data.project || data;
};

export const fetchProjectTasks = async (projectId, options = {}) => {
  const pid = requireId(projectId, "projectId");
  try {
    const data = await requestJson(
      `/api/projects/${pid}/tasks`,
      { method: "GET", ...options },
      "Failed to load tasks."
    );
    return Array.isArray(data) ? data : data.tasks || [];
  } catch (err) {
    if (err?.status !== 404) throw err;
    const fallbackData = await requestJson(
      `/api/tasks?ProjectId=${pid}`,
      { method: "GET", ...options },
      "Failed to load tasks."
    );
    return Array.isArray(fallbackData) ? fallbackData : fallbackData.tasks || [];
  }
};

export const fetchProjectTaskEmails = async (projectId, options = {}) => {
  const pid = requireId(projectId, "projectId");
  const data = await requestJson(
    `/api/projects/${pid}/tasks/emails`,
    { method: "GET", ...options },
    "Failed to load project emails."
  );
  return Array.isArray(data) ? data : data.emails || data.items || [];
};

export const createProjectTask = async (projectId, payload, options = {}) => {
  const pid = requireId(projectId, "projectId");
  const data = await requestJson(
    `/api/projects/${pid}/tasks`,
    {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
      ...options,
    },
    "Failed to create task."
  );
  return data.task || data;
};

export const updateProjectTask = async (_projectId, taskId, payload, options = {}) => {
  const tid = requireId(taskId, "taskId");
  const data = await requestJson(
    `/api/tasks/${tid}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload ?? {}),
      ...options,
    },
    "Failed to update task."
  );
  return data.task || data;
};

export const deleteProjectTask = async (_projectId, taskId, options = {}) => {
  const tid = requireId(taskId, "taskId");
  return requestJson(
    `/api/tasks/${tid}`,
    { method: "DELETE", ...options },
    "Failed to delete task."
  );
};

export const updateProjectById = async (projectId, payload, options = {}) => {
  const pid = requireId(projectId, "projectId");
  const data = await requestJson(
    `/api/projects/${pid}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload ?? {}),
      ...options,
    },
    "Failed to update project."
  );
  return data.project || data;
};
