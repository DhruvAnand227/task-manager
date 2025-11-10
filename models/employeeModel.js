import mongoose from "mongoose";

const employeeSchema = new mongoose.Schema({
    NAME: { type: String, required: true },
    AGE: { type: Number, required: true },
    DESIGNATION: {
        type: [
            {
                ROLE: { type: String, required: true },
                ASSIGNED: { type: Boolean, default: false }
            }
        ], default: []
    },
    WORKLOAD: { type: Number, default: 0 },
    DIVIDED_WORKLOAD: {
        type: [
            {
                WORK: { type: String, required: true },
                WORKLOAD: { type: Number, default: 0 }
            }
        ], default: []
    }
});

const Employee = mongoose.model("Employee", employeeSchema);

export default Employee;
