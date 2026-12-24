import express from 'express'
import { getProjectEmails } from '../controllers/taskscontroller.js';
const router=express.Router({ mergeParams: true })

router.get("/projects/:projectId/emails", getProjectEmails);

export default router