/* import express from "express";
import {
  registerUser,
  loginUser,
  adminLoginUser,
  verifyTokenController,
  getCurrentUser,
  getAllUsers,
  createUserByAdmin,
  updateUserRole,
  deleteUser,
} from "../controllers/usercontroller.js";
import { verifyToken, authorizeRoles } from "../middleware/Auth.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/admin/login", adminLoginUser);

router.get("/verify", verifyToken, verifyTokenController);
router.get("/me", verifyToken, getCurrentUser);

router.get("/", verifyToken, authorizeRoles("admin", "manager"), getAllUsers);

router.post("/", verifyToken, authorizeRoles("admin"), createUserByAdmin);
router.patch("/:id/role", verifyToken, authorizeRoles("admin"), updateUserRole);
router.delete("/:id", verifyToken, authorizeRoles("admin"), deleteUser);

export default router; */
import express from "express";
import {
  registerUser,
  loginUser,
  adminLoginUser,
  verifyTokenController,
  getCurrentUser,
  getAllUsers,
  getProjectAssignees,
  createUserByAdmin,
  updateUserRole,
  deleteUser,changePassword
} from "../controllers/usercontroller.js";
import { verifyToken, authorizeRoles } from "../middleware/Auth.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/admin/login", adminLoginUser);

router.get("/verify", verifyToken, verifyTokenController);
router.get("/me", verifyToken, getCurrentUser);
router.get("/assignees", verifyToken, authorizeRoles("admin", "manager"), getProjectAssignees);

router.get("/", verifyToken, authorizeRoles("admin", "manager"), getAllUsers);

router.post("/", verifyToken, authorizeRoles("admin"), createUserByAdmin);
router.patch("/:id/role", verifyToken, authorizeRoles("admin"), updateUserRole);
router.delete("/:id", verifyToken, authorizeRoles("admin"), deleteUser);
router.put("/change-password", verifyToken, changePassword);

export default router;  