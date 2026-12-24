import mongoose from "mongoose" 

const TaskSchema=new mongoose.Schema({
    ProjectId:{type:mongoose.Schema.Types.ObjectId,ref:"Project",required:true,index:true},
    TaskTitle:{type:String,required:true,trim:true},
    Description:{type:String,default:""}, 
    Type:{type:String,enum:['task','improvement','features','bug','other'],default:'task'},
    Priority:{type:String,enum:['low','medium','high','critical'],default:'medium'},
    Assignee:{type:String,required:true},
    Status:{type:String,enum:['Todo','Inprogress','Done'],default:'Todo'},
    DueDate:{type:Date},
},{timestamps:true})

export default mongoose.model("Tasks",TaskSchema)   
