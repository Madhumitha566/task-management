import express from "express";
import {
  createProject,
  deleteproject,
  getmemberProject,
  getmyproject,
  getProjectId,
  getProjects,
  updateProject,
} from "../controllers/projectcontroller.js";
import { verifyToken, authorizeRoles } from "../middleware/Auth.js";

const router = express.Router();

router.get("/", verifyToken, getProjects);
router.get("/:id", verifyToken, getProjectId);

router.post("/", verifyToken, authorizeRoles("admin", "manager"), createProject);
router.patch("/:id", verifyToken, authorizeRoles("admin", "manager"), updateProject);
router.delete("/:id", verifyToken, authorizeRoles("admin"), deleteproject);
router.get("/mine",verifyToken,getmyproject)
router.get("/me/projects",verifyToken,getmemberProject)

export default router;