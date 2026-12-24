import express from 'express'
import dotenv from 'dotenv' 
import cors from 'cors'
import connectDB  from './config/db.js' 
import UserRouter from './router/UserRouter.js'
import { seedAdminFromEnv } from './controllers/usercontroller.js'
import ProjectRouter from './router/ProjectRouter.js'
import TasksRouter from './router/TasksRouter.js'
import ProjectTaskRouter from './router/ProjectTaskRouter.js'
dotenv.config()
connectDB()
const app=express()
app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }))
app.use(express.json())


app.use('/api/auth',UserRouter) 
app.use('/api/projects',ProjectRouter)
app.use("/api/projects/:ProjectId/tasks",ProjectTaskRouter);
app.use('/api/tasks',TasksRouter)



const PORT=process.env.PORT||5000

const startServer = async () => {
  await  connectDB()
  await seedAdminFromEnv();
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
};

startServer();