import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Trash2 } from "lucide-react";
import {
  API_URL,
  fetchProjectById,
  getAuthHeaders,
  parseJson,
  updateProjectById,
} from "../hooks/projectApi.js"

const AdminSettings = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();

  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("active");
  const [priority, setPriority] = useState("medium");
  const [projectLead, setProjectLead] = useState("");
  const [teamMembersText, setTeamMembersText] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!projectId) return;
    let active = true;

    (async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const proj = await fetchProjectById(projectId);
        if (!active) return;

        setProjectName(proj?.ProjectName ?? proj?.name ?? "");
        setDescription(proj?.Description ?? proj?.description ?? "");
        setStatus(
          String(proj?.Status ?? proj?.status ?? "active")
            .toLowerCase()
            .replace(/[\s_-]+/g, "")
        );
        setPriority(
          String(proj?.Priority ?? proj?.priority ?? "medium").toLowerCase()
        );
        setProjectLead(proj?.ProjectLead ?? "");

        const rawMembers = proj?.TeamMember ?? proj?.TeamMembers ?? [];
        setTeamMembersText(
          Array.isArray(rawMembers) ? rawMembers.join(", ") : String(rawMembers || "")
        );
      } catch (err) {
        if (active) {
          setErrorMessage(err?.message || "Failed to load project settings.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [projectId]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMessage("");
    setErrorMessage("");

    const teamMembers = teamMembersText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    try {
      await updateProjectById(projectId, {
        ProjectName: projectName.trim(),
        Description: description.trim(),
        Status: status,
        Priority: priority,
        ProjectLead: projectLead.trim(),
        TeamMember: teamMembers,
      });
      setSavedMessage("Project settings updated.");
    } catch (err) {
      setErrorMessage(err?.message || "Could not update project settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async () => {
    const confirmed = window.confirm(
      "Delete this project? This action cannot be undone."
    );
    if (!confirmed) return;

    setDeleting(true);
    setErrorMessage("");
    try {
      const url = `${API_URL}/api/projects/${projectId}`;
      const res = await fetch(url, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const data = await parseJson(res, url);
      if (!res.ok) {
        throw new Error(data.message || "Failed to delete project.");
      }
      navigate("/admin/projects", { replace: true });
    } catch (err) {
      setErrorMessage(err?.message || "Could not delete project.");
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 min-h-screen bg-white p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(`/admin/projects/${projectId}`)}
            aria-label="Back to project"
            className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Project Settings
            </h1>
            <p className="text-xs text-slate-500">
              Manage project metadata, status, priority, and assigned team
            </p>
          </div>
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-400">
            Loading project settings...
          </div>
        ) : (
          <>
            <form
              onSubmit={handleSave}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Project Name
                  </label>
                  <input
                    type="text"
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="planning">Planning</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="onhold">On Hold</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Project Lead
                  </label>
                  <input
                    type="text"
                    value={projectLead}
                    onChange={(e) => setProjectLead(e.target.value)}
                    placeholder="lead@company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Team Members (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={teamMembersText}
                    onChange={(e) => setTeamMembersText(e.target.value)}
                    placeholder="member1@company.com, member2@company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {errorMessage && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                  {errorMessage}
                </div>
              )}

              {savedMessage && (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{savedMessage}</span>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>

            {/* Danger Zone */}
            <section className="bg-white border border-rose-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-rose-700">
                  Danger Zone
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permanently remove this project and its associated configuration.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDeleteProject}
                disabled={deleting}
                className="inline-flex items-center justify-center gap-2 border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 text-sm font-medium px-4 py-2 rounded-lg transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                {deleting ? "Deleting..." : "Delete Project"}
              </button>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminSettings;