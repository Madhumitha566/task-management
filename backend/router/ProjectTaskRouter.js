import express from 'express';
import {
  getProjectEmails,
  createTasks,
  getTasks,
} from '../controllers/taskscontroller.js';
import { verifyToken } from '../middleware/Auth.js';

const router = express.Router({ mergeParams: true });

router.get('/emails',verifyToken, getProjectEmails);
router.get('/', getTasks);
router.post('/', verifyToken, createTasks);

export default router;