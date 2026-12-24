import mongoose from "mongoose" 
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ProjectSchema=new mongoose.Schema({
    ProjectName:{type:String,required:true,trim:true},
    Description:{type:String,required:true,trim:true},
    Status:{type:String,enum:['planning','active','completed','onhold','cancelled'],default:"planning"},
    Priority:{type:String,enum:['low','medium','high'],default:"medium"},
    StartDate:{type:Date},
    EndDate:{type:Date},
  ProjectLead: {
      type: String,
      required: [true, "ProjectLead (manager email) is required"],
      trim: true,
      lowercase: true,
      match: [emailRegex, "ProjectLead must be a valid email"],
      validate: {
        validator: async function (email) {
          const User = mongoose.model("User");
          const manager = await User.findOne({ email, role: "manager" }).select("_id");
          return Boolean(manager);
        },
        message: "ProjectLead must be an existing user with the manager role",
      },
    },
    TeamMember: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          match: [emailRegex, "Each team member must be a valid email"],
        },
      ],
      default: [],
      validate: {
        validator: async function (emails) {
          if (!emails || emails.length === 0) return true;
          const User = mongoose.model("User");
          const uniqueEmails = [...new Set(emails)];
          const count = await User.countDocuments({
            email: { $in: uniqueEmails },
            role: "member",
          });
          return count === uniqueEmails.length;
        },
        message: "All TeamMember emails must belong to users with the member role",
      },
    },
},{timestamps:true})

export default mongoose.model("Project",ProjectSchema)  