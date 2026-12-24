import express from "express"
import {createTasks, deleteTask, getTaskById, getTasks, updateTask,getTaskHistory,getTaskStats} from "../controllers/taskscontroller.js"
import {verifyToken } from '../middleware/Auth.js'
const router=express.Router({ mergeParams: true })


router.post('/',createTasks)
router.get('/',verifyToken,getTasks)
router.get('/:id',verifyToken,getTaskById)
router.patch('/:id',updateTask)
router.delete('/:id',deleteTask)
router.get("/history", getTaskHistory);
router.get("/stats",verifyToken, getTaskStats);


export default router 