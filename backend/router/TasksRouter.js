import express from "express"
import {createTasks, deleteTask, getTaskById, getTasks, updateTask,getTaskHistory,getTaskStats, getmytask, getmemberTask} from "../controllers/taskscontroller.js"
import {verifyToken } from '../middleware/Auth.js'
const router=express.Router({ mergeParams: true })

router.get("/history", verifyToken, getTaskHistory);
router.get("/stats", verifyToken, getTaskStats);
router.post('/',createTasks)
router.get('/',getTasks)
router.get('/:id',getTaskById)
router.patch('/:id',updateTask)
router.delete('/:id',deleteTask)
router.get("/mine", verifyToken,getmytask)
router.get("/me/projects",verifyToken,getmemberTask)

export default router 