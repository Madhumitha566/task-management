import mongoose from "mongoose";
import Tasks from "../models/Tasks.js";
import Project from "../models/Project.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const normalizeStatus = (val) => {
  if (val === undefined || val === null || val === "") return undefined;
  const s = String(val).toLowerCase().replace(/[\s_-]+/g, "");
  if (s === "todo") return "Todo";
  if (s === "inprogress" || s === "active") return "Inprogress";
  if (s === "done" || s === "completed") return "Done";
  return val;
};

const normalizeType = (val) => {
  if (val === undefined || val === null || val === "") return undefined;
  const t = String(val).toLowerCase().trim();
  if (t === "feature") return "features";
  return t;
};

const normalizePriority = (val) => {
  if (val === undefined || val === null || val === "") return undefined;
  return String(val).toLowerCase().trim();
};

const parseDueDate = (raw, { allowClear = false } = {}) => {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return allowClear ? null : undefined;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "INVALID" : d;
};

const buildTaskFields = (body = {}, { partial = false } = {}) => {
  const fields = {};

  const rawTitle = body.TaskTitle ?? body.title;
  if (rawTitle !== undefined) {
    fields.TaskTitle = String(rawTitle).trim();
  }

  const rawDesc = body.Description ?? body.description;
  if (rawDesc !== undefined) {
    fields.Description = String(rawDesc);
  }

  const rawType = body.Type ?? body.type;
  if (rawType !== undefined) {
    fields.Type = normalizeType(rawType);
  } else if (!partial) {
    fields.Type = "task";
  }

  const rawPriority = body.Priority ?? body.priority;
  if (rawPriority !== undefined) {
    fields.Priority = normalizePriority(rawPriority);
  } else if (!partial) {
    fields.Priority = "medium";
  }

  const rawAssignee = body.Assignee ?? body.assignee;
  if (rawAssignee !== undefined) {
    fields.Assignee = String(rawAssignee).trim();
  }

  const rawStatus = body.Status ?? body.status;
  if (rawStatus !== undefined) {
    fields.Status = normalizeStatus(rawStatus);
  } else if (!partial) {
    fields.Status = "Todo";
  }

  const rawDue = body.DueDate ?? body.dueDate;
  if (rawDue !== undefined) {
    const parsed = parseDueDate(rawDue, { allowClear: partial });
    if (parsed === "INVALID") {
      const err = new Error("Invalid DueDate");
      err.statusCode = 400;
      throw err;
    }
    if (parsed !== undefined) {
      fields.DueDate = parsed;
    }
  }

  return fields;
};

// Create task
export const createTasks = async (req, res, next) => {
  try {
    const ProjectId =
      req.params.ProjectId || req.params.projectId || req.body.ProjectId;
    if (!ProjectId || !isValidId(ProjectId)) {
      return res.status(400).json({ message: "Valid ProjectId is required" });
    }

    const project = await Project.findById(ProjectId).lean();
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const fields = buildTaskFields(req.body, { partial: false });
    if (!fields.TaskTitle) {
      return res.status(400).json({ message: "TaskTitle is required" });
    }

    const fallbackAssignee =
      project.ProjectLead ||
      (Array.isArray(project.TeamMember) && project.TeamMember[0]) ||
      "Unassigned";
    if (!fields.Assignee) {
      fields.Assignee = String(fallbackAssignee).trim();
    }

    const task = await Tasks.create({ ...fields, ProjectId });
    return res.status(201).json({ task });
  } catch (err) {
    if (err.statusCode === 400) {
      return res.status(400).json({ message: err.message });
    }
    if (err.code === 11000) {
      return res.status(409).json({ message: "Task already exists in project" });
    }
    if (err.name === "ValidationError" || err.name === "CastError") {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

// Get tasks
export const getTasks = async (req, res, next) => {
  try {
    const filter = {};
    const ProjectId =
      req.params.ProjectId || req.params.projectId || req.query.ProjectId;

    if (ProjectId) {
      if (!isValidId(ProjectId)) {
        return res.status(400).json({ message: "Invalid ProjectId" });
      }
      filter.ProjectId = ProjectId;
    }

    const status = normalizeStatus(req.query.Status ?? req.query.status);
    const priority = normalizePriority(req.query.Priority ?? req.query.priority);
    const type = normalizeType(req.query.Type ?? req.query.type);

    if (status) filter.Status = status;
    if (priority) filter.Priority = priority;
    if (type) filter.Type = type;

    const tasks = await Tasks.find(filter)
      .populate("ProjectId", "ProjectName Status")
      .sort({ createdAt: -1 });

    return res.json({ tasks });
  } catch (err) {
    next(err);
  }
};

// Get task by ID
export const getTaskById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid task id" });
    }

    const task = await Tasks.findById(id).populate(
      "ProjectId",
      "ProjectName Status"
    );
    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    return res.json({ task });
  } catch (err) {
    next(err);
  }
};

// Update task
export const updateTask = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid task ID" });
    }

    const updates = buildTaskFields(req.body, { partial: true });

    const nextProjectId = req.body.ProjectId ?? req.body.projectId;
    if (nextProjectId !== undefined) {
      if (!isValidId(nextProjectId)) {
        return res.status(400).json({ message: "Invalid ProjectId" });
      }
      const projectExists = await Project.exists({ _id: nextProjectId });
      if (!projectExists) {
        return res.status(404).json({ message: "Target project not found" });
      }
      updates.ProjectId = nextProjectId;
    }

    const updatedTask = await Tasks.findByIdAndUpdate(id, updates, {
      returnDocument: "after",
      runValidators: true,
    });

    if (!updatedTask) {
      return res.status(404).json({ message: "Task not found" });
    }

    return res.json({ task: updatedTask });
  } catch (err) {
    if (err.statusCode === 400) {
      return res.status(400).json({ message: err.message });
    }
    if (err.name === "ValidationError" || err.name === "CastError") {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

// Delete task
export const deleteTask = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid task ID" });
    }

    const deletedTask = await Tasks.findByIdAndDelete(id);
    if (!deletedTask) {
      return res.status(404).json({ message: "Task not found" });
    }

    return res.json({ message: "Task is deleted" });
  } catch (err) {
    next(err);
  }
};

const extractEmail = (entry) => {
  if (!entry) return "";
  if (typeof entry === "string") {
    const match = entry.trim().match(/<([^>]+)>/);
    return (match ? match[1] : entry).trim().toLowerCase();
  }
  if (typeof entry === "object") {
    return String(
      entry.email ??
        entry.Email ??
        entry.managerEmail ??
        entry.ManagerEmail ??
        ""
    )
      .trim()
      .toLowerCase();
  }
  return "";
};

const getManagerEmail = (project = {}) => {
  const candidates = [
    project.ManagerEmail,
    project.managerEmail,
    project.ProjectManagerEmail,
    project.projectManagerEmail,
    project.ProjectLeadEmail,
    project.LeadEmail,
    project.manager?.email,
    project.Manager?.email,
    project.ProjectManager?.email,
    project.ProjectLead,
  ];

  for (const c of candidates) {
    const email = extractEmail(c);
    if (email) return email;
  }

  return "";
};

const getMemberEmails = (project = {}) => {
  const rawMembers = project.TeamMember ?? project.TeamMembers ?? [];
  if (!Array.isArray(rawMembers)) return [];

  return [
    ...new Set(rawMembers.map(extractEmail).filter(Boolean)),
  ];
};


export const getProjectEmails = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ message: "Invalid projectId" });
    }

    const project = await Project.findById(projectId).lean();
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const managerEmail = getManagerEmail(project);
    const memberEmails = getMemberEmails(project);

    return res.json({
      managerEmail,
      memberEmails,
      emails: [...new Set([managerEmail, ...memberEmails].filter(Boolean))],
    });
  } catch (err) {
    next(err);
  }
};

// In getTaskHistory export:
export const getTaskHistory = async (req, res, next) => {
  try {
    const filter = {};
    const projectId = req.params.ProjectId || req.params.projectId || req.query.projectId;
    if (projectId) {
      if (!isValidId(projectId)) {
        return res.status(400).json({ message: "Invalid projectId" });
      }
      filter.projectId = new mongoose.Types.ObjectId(projectId);
    }
    const history = await Tasks.find(filter).sort({ createdAt: -1 }).limit(30);
    return res.json({ history });
  } catch (err) {
    next(err);
  }
};


export const getTaskStats = async (req, res, next) => {
  try {
    const filter = {};
    const ProjectId =
      req.params.ProjectId ||
      req.params.projectId ||
      req.query.ProjectId ||
      req.query.projectId;

    if (ProjectId) {
      if (!isValidId(ProjectId)) {
        return res.status(400).json({ message: "Invalid ProjectId" });
      }
      filter.ProjectId = new mongoose.Types.ObjectId(ProjectId);
    }

    const assignee = req.query.assignee?.trim();
    if (assignee) {
      filter.Assignee = assignee;
    }

    const now = new Date();

    const [totalTasks, inProgressTasks, overdueTasks, doneTasks] =
      await Promise.all([
        Tasks.find(filter)
          .populate("ProjectId", "ProjectName Status")
          .sort({ createdAt: -1 })
          .lean(),
        Tasks.find({ ...filter, Status: "Inprogress" })
          .populate("ProjectId", "ProjectName Status")
          .sort({ DueDate: 1 })
          .lean(),
        Tasks.find({
          ...filter,
          Status: { $ne: "Done" },
          DueDate: { $exists: true, $ne: null, $lt: now },
        })
          .populate("ProjectId", "ProjectName Status")
          .sort({ DueDate: 1 })
          .lean(),
        Tasks.countDocuments({ ...filter, Status: "Done" }),
      ]);

    return res.json({
      counts: {
        total: totalTasks.length,
        inProgress: inProgressTasks.length,
        overdue: overdueTasks.length,
        done: doneTasks,
      },
      tasksDetails: totalTasks,
      inProgressTasks,
      overdueTasks,
    });
  } catch (err) {
    next(err);
  }
};

export const getmytask= async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const email = (req.user.email || "").toLowerCase();

    // Optional: include tasks inside projects led by this manager
    const managedProjects = await Project.find({
      $or: [{ ProjectLead: userId }, { managerId: userId }, { managers: userId }],
    }).select("_id");
    const managedProjectIds = managedProjects.map((p) => p._id);

    const taskFilter =
      req.user.role === "admin"
        ? {}
        : {
            $or: [
              { assignedTo: userId },
              { assigneeId: userId },
              ...(email ? [{ assignee: email }, { Assignee: email }] : []),
              ...(managedProjectIds.length
                ? [{ ProjectId: { $in: managedProjectIds } }, { projectId: { $in: managedProjectIds } }]
                : []),
            ],
          };

    const tasks = await Tasks.find(taskFilter).sort({ createdAt: -1 });
    return res.json({ tasks });
  } catch (err) {
    return res.status(500).json({ message: "Failed to load assigned tasks" });
  }
}


export const getmemberTask= async (req, res) => {
  const tasks = await Tasks.find({ assigneeId: req.user.id }); // scope to current user
  res.json({ tasks });
}