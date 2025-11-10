import promptSync from "prompt-sync";
import "../database_connection.js";
import Employee from "../models/employeeModel.js";
import Task from "../models/tasksModel.js";
import MaxHeap from "../utils/priorityQueue.js";
import helperFunctions from "./Optimizer.js";

const prompt = promptSync();

class TaskManagerMethods {
    async addEmployee() {
        try {
            const name = prompt("Enter employee name: ");
            const age = Number(prompt(`Enter age of ${name}: `));
            const totalRoles = Number(prompt(`Enter the number of roles that ${name} have: `));

            const newEmployee = new Employee({
                NAME: name.toUpperCase(),
                AGE: age,
            });

            await newEmployee.save();

            for (let i = 0; i < totalRoles; i++) {
                const designation = prompt(`${i + 1}. Enter role of ${name}: `);

                await Employee.updateOne(
                    { _id: newEmployee._id },
                    {
                        $push: {
                            DESIGNATION: { ROLE: designation.toUpperCase() },
                            DIVIDED_WORKLOAD: { WORK: designation.toUpperCase(), WORKLOAD: 0 }
                        }
                    }
                );

            }

            console.log(`✅ Employee "${name}" added successfully!`);
        } catch (err) {
            console.log("❌ Error in adding employee data:", err.message);
        }
    }

    async addTask() {
        try {
            const taskName = prompt("Enter task name: ");

            const findTask = await Task.findOne({ TASK: taskName.toUpperCase(), COMPLETED: false });

            if (findTask != null) {
                console.log(`${taskName.toUpperCase()} already pending to complete in database`, '\n')
                console.log(`Do you want to increase number of employee's assigned to ${taskName.toUpperCase()} ?`);

                const reply = prompt("y for yes || n for no : ");

                if (reply === 'y') {
                    const newEmployees = Number(prompt("Enter the number of employee's: "));

                    const addedEmployees = findTask.EMPLOYEE_REQUIRED + newEmployees;

                    await Task.updateOne(
                        { _id: findTask._id },
                        { $set: { EMPLOYEE_REQUIRED: addedEmployees } }
                    );

                    console.log("New Employee's added successfully!");
                }

                return;
            }

            const priority = Number(prompt("Enter task priority (1-10): "));
            const employeeRequired = Number(prompt(`Enter the total employee's required for ${taskName}: `));
            const deadline = prompt("Enter deadline (YYYY-MM-DD): ");
            let dependency = prompt("Enter dependent task (or press Enter if none): ");

            let dependencyArray = [];

            while (true) {
                if (dependency === "") {
                    break;
                }
                else {
                    const task = await Task.findOne({ TASK: dependency.toUpperCase() });

                    if (!task) {
                        console.log("This dependency does'nt exist in database", '\n');
                        console.log(`Add ${dependency} first`);
                        return;
                    }
                    dependencyArray.push({ DEPENDENT_TASKS: dependency.toUpperCase(), ID: task._id });

                    if (task.DEPENDENCY.length !== 0) {
                        for (const dependents of task.DEPENDENCY) {
                            dependencyArray.push({ DEPENDENT_TASKS: dependents.DEPENDENT_TASKS.toUpperCase(), ID: dependents.ID });
                        }
                    }

                    dependency = prompt("Enter dependent task (or press Enter if none): ");
                }
            }

            const newTask = new Task({
                TASK: taskName.toUpperCase(),
                PRIORITY: priority,
                EMPLOYEE_REQUIRED: employeeRequired,
                DEADLINE: new Date(deadline),
                DEPENDENCY: (dependencyArray.length > 0) ? dependencyArray : [],
            });

            await newTask.save();
            console.log(`✅ Task "${taskName}" added successfully!`);
        } catch (err) {
            console.log("❌ Error in adding task data:", err.message);
        }
    }

    async assignTasks() {
        try {
            const taskHeap = new MaxHeap("PRIORITY");
            const employeeHeap = new MaxHeap("WORKLOAD");
            const helper = new helperFunctions();
            let unassignedTasks = [];
            let dependentTasks = [];

            const pendingTasks = await Task.find({
                COMPLETED: false,
                $expr: { $lt: [{ $size: "$ASSIGNED_TO" }, "$EMPLOYEE_REQUIRED"] }
            });

            if (pendingTasks.length === 0) {
                console.log("No unassigned task available right now!");
                return;
            }

            for (let i = 0; i < pendingTasks.length; i++) {
                taskHeap.push(pendingTasks[i]);
            }

            let dependencyMap = new Map();
            helper.buildDependencyMap(pendingTasks, dependencyMap);
            const result = helper.topologicalSort(pendingTasks, dependencyMap);

            const size = taskHeap.size();

            for (let j = 0; j < size; j++) {
                // fetch employee data who's designation is same as heap top task name
                const top = taskHeap.top();

                let dependenciesCompleted = true;
                for (const dependents of top.DEPENDENCY) {
                    const dependentData = await Task.findById({ _id: dependents.ID });

                    if (dependentData.COMPLETED === false) {
                        dependenciesCompleted = false;
                        break;
                    }
                }

                if (!dependenciesCompleted) {
                    dependentTasks.push(top.TASK);
                    taskHeap.pop();
                    continue;
                }

                const employeeData = await Employee.find({ "DESIGNATION.ROLE": top.TASK, WORKLOAD: { $lt: 100 } });

                if (employeeData.length === 0) {
                    unassignedTasks.push(top.TASK);
                    taskHeap.pop();
                    continue;
                }

                employeeHeap.clear();
                for (let k = 0; k < employeeData.length; k++) {
                    employeeHeap.push({ ...employeeData[k]._doc, WORKLOAD: -employeeData[k].WORKLOAD });
                }

                while (!employeeHeap.isEmpty()) {
                    let taskAssigned = false;
                    if (!taskAssigned) {
                        const workLoad = helper.generateWorkload(new Date(), top.DEADLINE, top.PRIORITY);

                        const topEmployee = employeeHeap.top();
                        const currentWorkload = -topEmployee.WORKLOAD; // convert back to positive

                        const findEmployeeAssigned = await Task.findOne({
                            TASK: top.TASK,
                            "ASSIGNED_TO.NAME": topEmployee.NAME
                        })

                        if (!findEmployeeAssigned && currentWorkload + workLoad < 100) {
                            await Task.updateOne(
                                { TASK: top.TASK },
                                { $push: { ASSIGNED_TO: { NAME: topEmployee.NAME, ID: topEmployee._id } } }
                            );
                            // 1️⃣ Update DESIGNATION -> ASSIGNED: true
                            await Employee.updateOne(
                                { _id: topEmployee._id, "DESIGNATION.ROLE": top.TASK },
                                { $set: { "DESIGNATION.$.ASSIGNED": true } }
                            );

                            // 2️⃣ Update DIVIDED_WORKLOAD -> WORKLOAD updated
                            await Employee.updateOne(
                                { _id: topEmployee._id, "DIVIDED_WORKLOAD.WORK": top.TASK },
                                { $set: { "DIVIDED_WORKLOAD.$.WORKLOAD": workLoad } }
                            );

                            // 3️⃣ Update main WORKLOAD (overall)
                            await Employee.updateOne(
                                { _id: topEmployee._id },
                                { $set: { WORKLOAD: currentWorkload + workLoad } }
                            );

                            taskAssigned = true;

                            employeeHeap.pop();
                        }
                        else {
                            employeeHeap.pop();
                        }
                    }
                }

                if (!taskAssigned) {
                    unassignedTasks.push(top.TASK);
                }

                taskHeap.pop();
            }

            if (unassignedTasks.length > 0) {
                console.log("\n These tasks could not be assigned due to lack of employees:\n");
                unassignedTasks.forEach((task, i) => console.log(`${i + 1}. ${task}`));
            } else {
                console.log("\n All tasks successfully assigned!");
            }

            if (dependentTasks.length > 0) {
                console.log("\n These tasks could not be assigned because their dependencies are not completed\n");
                dependentTasks.forEach((task, i) => console.log(`${i + 1}. ${task}`));
            } else {
                console.log("\n All tasks successfully assigned!");
            }

        }
        catch (err) {
            console.log("Error in assigning tasks", err);
        }
    }

    async showPendingTasks() {
        const helper = new helperFunctions();
        const dependencyMap = new Map();

        const allTasks = await Task.find();
        const pendingTasks = await Task.find({ COMPLETED: false });

        helper.buildDependencyMap(allTasks, dependencyMap);
        const tasks = helper.topologicalSort(allTasks, dependencyMap);
        console.log('\n', "Execution order of all tasks:", '\n');

        let i = 1;
        for (const [key, value] of tasks) {
            if (i >= tasks.size) process.stdout.write(`${key}`);
            else process.stdout.write(`${key} -> `);
            i++;
        }
        console.log('\n', '\n', "Pending Tasks:", '\n');

        let uncompletedTasks = [];

        for (const task of pendingTasks) {
            uncompletedTasks.push(task.TASK);
        }

        console.log(uncompletedTasks);
    }

    async markComplete() {
        const task = prompt("Enter the task that you want to mark as complete: ");
        const findTask = await Task.findOne({ TASK: task.toUpperCase() });

        if (!findTask) {
            console.log("No such task exists!");
            return;
        }

        if (findTask.ASSIGNED_TO.length < findTask.EMPLOYEE_REQUIRED) {
            console.log("Not enough employees assigned to mark this task as completed!");
            return;
        }

        // 🔁 Loop over all assigned employees
        for (let i = 0; i < findTask.ASSIGNED_TO.length; i++) {
            const id = findTask.ASSIGNED_TO[i].ID;
            const findEmployee = await Employee.findById(id);

            if (!findEmployee) continue; // safety check

            // 🔁 Loop through each employee’s roles
            for (let j = 0; j < findEmployee.DESIGNATION.length; j++) {
                if (findEmployee.DESIGNATION[j].ROLE === findTask.TASK) {
                    const workload = findEmployee.DIVIDED_WORKLOAD[j].WORKLOAD;

                    // ✅ Single query update (both arrays + main workload)
                    await Employee.updateOne(
                        { _id: id },
                        {
                            $set: {
                                [`DESIGNATION.${j}.ASSIGNED`]: false,
                                [`DIVIDED_WORKLOAD.${j}.WORKLOAD`]: 0
                            },
                            $inc: { WORKLOAD: -workload }
                        }
                    );
                }
            }
        }

        // ✅ Mark the task as complete
        await Task.updateOne(
            { TASK: task.toUpperCase() },
            { $set: { COMPLETED: true } }
        );

        console.log("✅ Task marked as completed and all employees updated successfully!");
    }

}

export default TaskManagerMethods;
