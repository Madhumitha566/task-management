import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";

const DEFAULT_MANAGERS = [
  { email: "manager@company.com", name: "Alex Rivera", role: "manager" },
];

const DEFAULT_MEMBERS = [
  { email: "member1@company.com", name: "Priya Nair", role: "member" },
  { email: "member2@company.com", name: "Rohan Das", role: "member" },
];

const normalizeRoleUsers = (list, role) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list
    .filter((u) => {
      if (!u?.email) return false;
      if (u.role && String(u.role).toLowerCase() !== role) return false;
      const key = String(u.email).trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((u) => ({
      ...u,
      email: String(u.email).trim().toLowerCase(),
    }));
};

const normalizeStatus = (status) => {
  const s = String(status || "planning").toLowerCase();
  return s === "on-hold" ? "onhold" : s;
};

const NewProjectForm = ({
  isOpen,
  onClose,
  onCreateProject,
  workspaceName = "Spotify Inc",
  managers = DEFAULT_MANAGERS,
  members = DEFAULT_MEMBERS,
  projectLeadOptions,
  teamMemberOptions,
  defaultLead,
}) => {
  const managerList = useMemo(() => {
    const raw =
      Array.isArray(projectLeadOptions) && projectLeadOptions.length > 0
        ? projectLeadOptions
        : managers;
    const filtered = normalizeRoleUsers(raw, "manager");
    return filtered.length > 0 ? filtered : DEFAULT_MANAGERS;
  }, [projectLeadOptions, managers]);

  const memberList = useMemo(() => {
    const raw =
      Array.isArray(teamMemberOptions) && teamMemberOptions.length > 0
        ? teamMemberOptions
        : members;
    const filtered = normalizeRoleUsers(raw, "member");
    return filtered.length > 0 ? filtered : DEFAULT_MEMBERS;
  }, [teamMemberOptions, members]);

  const initialLead = useMemo(() => {
    const preferred = String(defaultLead || "").trim().toLowerCase();
    if (preferred && managerList.some((m) => m.email === preferred)) {
      return preferred;
    }
    return managerList[0]?.email || "";
  }, [defaultLead, managerList]);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    status: "planning",
    priority: "medium",
    startDate: "2025-10-26",
    endDate: "2025-10-31",
    lead: initialLead,
    teamMembers: [],
  });
  const [memberSelect, setMemberSelect] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setFormData((prev) => ({
      ...prev,
      lead:
        prev.lead && managerList.some((m) => m.email === prev.lead)
          ? prev.lead
          : initialLead,
      teamMembers: prev.teamMembers.filter((email) =>
        memberList.some((m) => m.email === email)
      ),
    }));
  }, [isOpen, initialLead, managerList, memberList]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const availableMembers = memberList.filter(
    (m) => !formData.teamMembers.includes(m.email)
  );

  const handleAddMember = (email) => {
    if (!email) return;
    const normalized = String(email).trim().toLowerCase();
    if (!memberList.some((m) => m.email === normalized)) return;
    setFormData((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.includes(normalized)
        ? prev.teamMembers
        : [...prev.teamMembers, normalized],
    }));
    setMemberSelect("");
  };

  const handleRemoveMember = (email) => {
    setFormData((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.filter((item) => item !== email),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedName = formData.name.trim();
    const trimmedDesc = formData.description.trim();

    if (!trimmedName) {
      setError("Project Name is required.");
      return;
    }

    if (!trimmedDesc) {
      setError("Description is required.");
      return;
    }

    if (!formData.lead) {
      setError("Please select a Project Lead (manager).");
      return;
    }

    if (
      formData.startDate &&
      formData.endDate &&
      formData.endDate < formData.startDate
    ) {
      setError("End Date cannot be earlier than Start Date.");
      return;
    }

    const payload = {
      ProjectName: trimmedName,
      Description: trimmedDesc,
      Status: normalizeStatus(formData.status),
      Priority: formData.priority,
      StartDate: formData.startDate || undefined,
      EndDate: formData.endDate || undefined,
      ProjectLead: formData.lead,
      TeamMember: formData.teamMembers,
      workspaceName,
    };

    setSubmitting(true);
    try {
      if (onCreateProject) {
        await onCreateProject(payload);
      }
      setFormData({
        name: "",
        description: "",
        status: "planning",
        priority: "medium",
        startDate: "2025-10-26",
        endDate: "2025-10-31",
        lead: initialLead,
        teamMembers: [],
      });
      setMemberSelect("");
      onClose?.();
    } catch (err) {
      setError(err?.message || "Failed to create project.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl my-8 overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between">
          <div>
            <h2
              id="create-project-title"
              className="text-xl font-bold text-slate-900"
            >
              Create New Project
            </h2>
            
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-6 pb-6 space-y-4">
          {error && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          {/* Project Name */}
          <div>
            <label
              htmlFor="project-name"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Project Name
            </label>
            <input
              id="project-name"
              type="text"
              required
              value={formData.name}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder="Music Streaming App"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="project-description"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Description
            </label>
            <textarea
              id="project-description"
              rows={3}
              required
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              placeholder="Building Music Streaming App for android and iOS"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-y"
            />
          </div>

          {/* Status & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="project-status"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Status
              </label>
              <select
                id="project-status"
                value={formData.status}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, status: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="onhold">On Hold</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="project-priority"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Priority
              </label>
              <select
                id="project-priority"
                value={formData.priority}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, priority: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          {/* Start Date & End Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="project-start-date"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Start Date
              </label>
              <input
                id="project-start-date"
                type="date"
                value={formData.startDate}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    startDate: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="project-end-date"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                End Date
              </label>
              <input
                id="project-end-date"
                type="date"
                value={formData.endDate}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, endDate: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Project Lead (Managers Only) */}
          <div>
            <label
              htmlFor="project-lead"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Project Lead (Manager)
            </label>
            <select
              id="project-lead"
              value={formData.lead}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, lead: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {managerList.map((manager) => (
                <option key={manager.email} value={manager.email}>
                  {manager.name
                    ? `${manager.name} (${manager.email})`
                    : manager.email}
                </option>
              ))}
            </select>
          </div>

          {/* Team Members (Members Only) */}
          <div>
            <label
              htmlFor="project-team-members"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Team Members
            </label>
            <select
              id="project-team-members"
              value={memberSelect}
              onChange={(e) => handleAddMember(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Add team members</option>
              {availableMembers.map((member) => (
                <option key={member.email} value={member.email}>
                  {member.name
                    ? `${member.name} (${member.email})`
                    : member.email}
                </option>
              ))}
            </select>

            {formData.teamMembers.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {formData.teamMembers.map((email) => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1.5 bg-sky-100 text-sky-800 text-xs font-medium px-2.5 py-1 rounded-md"
                  >
                    <span>{email}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(email)}
                      aria-label={`Remove ${email}`}
                      className="text-sky-700 hover:text-sky-950 font-semibold leading-none"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg shadow-sm transition-colors"
            >
              {submitting ? "Creating..." : "Create Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default NewProjectForm;