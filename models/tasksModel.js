import mongoose from "mongoose";

const taskSchema = new mongoose.Schema({
    TASK: { type: String, required: true },
    PRIORITY: { type: Number, min: 1, max: 10, required: true },
    ASSIGNED_TO: {
        type: [
            {
                NAME: { type: String, required: true },
                ID: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true }
            }
        ],
        default: []
    },
    EMPLOYEE_REQUIRED: { type: Number, required: true },
    DEADLINE: { type: Date, required: true },
    DEPENDENCY: {
        type: [
            {
                DEPENDENT_TASKS: { type: String, required: true },
                ID: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true }
            }
        ],
        default: []
    },
    COMPLETED: { type: Boolean, default: false }
});

const Task = mongoose.model("Task", taskSchema);

export default Task;
