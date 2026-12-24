import mongoose from "mongoose";
import Project from "../models/Project.js";
import User from "../models/User.js";
// import Task from "../models/Task.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const normalizeEmails = (input) => {
  if (!input) return [];
  const raw = Array.isArray(input)
    ? input
    : String(input)
        .split(",")
        .map((s) => s.trim());

  return [...new Set(raw.map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
};

const validateLeadAndMembers = async ({ leadEmail, memberEmails }) => {
  if (!leadEmail) {
    return {
      error: { status: 400, message: "ProjectLead (manager email) is required." },
    };
  }

  const manager = await User.findOne({ email: leadEmail, role: "manager" }).select("email");
  if (!manager) {
    return {
      error: {
        status: 400,
        message: `ProjectLead "${leadEmail}" must belong to a user with the manager role.`,
      },
    };
  }

  if (memberEmails.length > 0) {
    const members = await User.find({
      email: { $in: memberEmails },
      role: "member",
    }).select("email");

    const validSet = new Set(members.map((u) => u.email.toLowerCase()));
    const invalid = memberEmails.filter((email) => !validSet.has(email));

    if (invalid.length > 0) {
      return {
        error: {
          status: 400,
          message: `TeamMember emails must belong to users with the member role. Invalid: ${invalid.join(", ")}`,
        },
      };
    }
  }

  return { leadEmail: manager.email, memberEmails };
};

// Create Project
export const createProject = async (req, res, next) => {
  try {
    const leadEmail = String(req.body.ProjectLead ?? req.body.lead ?? "")
      .trim()
      .toLowerCase();

    const memberEmails = normalizeEmails(
      req.body.TeamMember ?? req.body.TeamMembers ?? req.body.teamMembers
    );

    const check = await validateLeadAndMembers({ leadEmail, memberEmails });
    if (check.error) {
      return res.status(check.error.status).json({ message: check.error.message });
    }

    const project = await Project.create({
      ProjectName: String(req.body.ProjectName ?? req.body.name ?? "").trim(),
      Description: String(req.body.Description ?? req.body.description ?? "").trim(),
      Status: req.body.Status ?? req.body.status ?? "planning",
      Priority: req.body.Priority ?? req.body.priority ?? "medium",
      StartDate: req.body.StartDate ?? req.body.startDate,
      EndDate: req.body.EndDate ?? req.body.endDate,
      ProjectLead: check.leadEmail,
      TeamMember: check.memberEmails,
    });

    return res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
};

// Get Project by ID
export const getProjectId = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid Project Id" });
    }

    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    return res.json({ project });
  } catch (err) {
    next(err);
  }
};

// Get Projects
export const getProjects = async (req, res, next) => {
  try {
    const filter = {};
    const status = req.query.status ?? req.query.Status;
    const priority = req.query.priority ?? req.query.Priority;

    if (status) filter.Status = status;
    if (priority) filter.Priority = priority;

    const projects = await Project.find(filter).sort({ createdAt: -1 });
    return res.json({ projects });
  } catch (err) {
    next(err);
  }
};

// Update Project
export const updateProject = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid Project Id" });
    }

    const existing = await Project.findById(id);
    if (!existing) {
      return res.status(404).json({ message: "Project not found" });
    }

    const nextLead =
      req.body.ProjectLead !== undefined || req.body.lead !== undefined
        ? String(req.body.ProjectLead ?? req.body.lead ?? "").trim().toLowerCase()
        : existing.ProjectLead;

    const nextMembers =
      req.body.TeamMember !== undefined ||
      req.body.TeamMembers !== undefined ||
      req.body.teamMembers !== undefined
        ? normalizeEmails(
            req.body.TeamMember ?? req.body.TeamMembers ?? req.body.teamMembers
          )
        : normalizeEmails(existing.TeamMember);

    const check = await validateLeadAndMembers({
      leadEmail: nextLead,
      memberEmails: nextMembers,
    });
    if (check.error) {
      return res.status(check.error.status).json({ message: check.error.message });
    }

    const updatedProject = await Project.findByIdAndUpdate(
      id,
      {
        ...req.body,
        ProjectLead: check.leadEmail,
        TeamMember: check.memberEmails,
      },
      { new: true, runValidators: true }
    );

    return res.json({ project: updatedProject });
  } catch (err) {
    next(err);
  }
};

// Delete Project
export const deleteproject = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid Project Id" });
    }

    const deletedProject = await Project.findByIdAndDelete(id);
    if (!deletedProject) {
      return res.status(404).json({ message: "Project not found" });
    }

    // await Task.deleteMany({ project: id });

    return res.json({
      message: "Project and associated tasks deleted",
      project: deletedProject,
    });
  } catch (err) {
    next(err);
  }
};


// GET /api/projects/mine (or inside GET /api/projects when role === 'manager')
export const getmyproject= async (req, res,next) => {
  try {
    const userId = req.user.id || req.user._id;
    const email = (req.user.email || "").toLowerCase();

    const filter =
      req.user.role === "admin"
        ? {}
        : {
            $or: [
              { ProjectLead: userId },
              { managerId: userId },
              { managers: userId },
              { TeamMember: userId },
              ...(email
                ? [
                    { ProjectLeadEmail: email },
                    { "ProjectLead.email": email },
                  ]
                : []),
            ],
          };

    const projects = await Project.find(filter).sort({ createdAt: -1 });
    return res.json({ projects });
  } catch (err) {
    return res.status(500).json({ message: "Failed to load assigned projects" });
  }
}

export const getmemberProject=async (req, res) => {
  const projects = await Project.find({ memberId: req.user.id }); // scope to current user
  res.json({ projects });
}

