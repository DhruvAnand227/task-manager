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
            const name = prompt("Enter employee name: ").trim();
            const age = Number(prompt(`Enter age of ${name}: `));
            const totalRoles = Number(prompt(`Enter the number of roles that ${name} have: `));

            // basic validation
            if (!name) return console.log("❌ Name is required");
            if (!Number.isFinite(age) || age <= 0) return console.log("❌ Age must be a positive number");
            if (!Number.isInteger(totalRoles) || totalRoles < 0) return console.log("❌ Total roles must be 0 or more");

            const newEmployee = new Employee({
                NAME: name.toUpperCase(),
                AGE: age,
                WORKLOAD: 0,
            });
            await newEmployee.save();

            const seen = new Set(); // avoid duplicate roles

            for (let i = 0; i < totalRoles; i++) {
                const designation = prompt(`${i + 1}. Enter role of ${name}: `).trim().toUpperCase();
                if (!designation) {
                    console.log("⏭️  Empty role skipped");
                    continue;
                }
                if (seen.has(designation)) {
                    console.log(`⚠️  Duplicate role "${designation}" skipped`);
                    continue;
                }
                seen.add(designation);

                // single DB call: push to both arrays
                await Employee.updateOne(
                    { _id: newEmployee._id },
                    {
                        $push: {
                            DESIGNATION: { ROLE: designation, ASSIGNED: false },
                            DIVIDED_WORKLOAD: { WORK: designation, WORKLOAD: 0 }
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
            const taskName = prompt("Enter task name: ").toUpperCase();

            // STEP 1: Check if task already exists & is incomplete
            const existingTask = await Task.findOne({ TASK: taskName, COMPLETED: false });

            if (existingTask) {
                console.log(`\n${taskName} is already pending!\n`);
                console.log(`Do you want to increase required employees?`);

                const reply = prompt("y for yes, n for no: ");

                if (reply === "y") {
                    const more = Number(prompt("Enter additional employees required: "));
                    await Task.updateOne(
                        { _id: existingTask._id },
                        { $inc: { EMPLOYEE_REQUIRED: more } }
                    );
                    console.log("Employees updated successfully!");
                }

                return;
            }

            // STEP 2: New task info
            const priority = Number(prompt("Enter task priority (1-10): "));
            const employeeRequired = Number(prompt(`Enter employees required: `));
            const deadline = new Date(prompt("Enter deadline (YYYY-MM-DD): "));

            // STEP 3: Collect dependencies (only direct, no recursive merging)
            let dependencyArray = [];
            let depName = prompt("Enter dependent task (or press Enter if none): ");

            while (depName !== "") {
                depName = depName.toUpperCase();

                // Find dependency task
                const depTask = await Task.findOne({ TASK: depName });

                if (!depTask) {
                    console.log(`Dependency ${depName} does not exist. Add it first!`);
                    return;
                }

                // Avoid duplicates
                if (!dependencyArray.some(d => d.DEPENDENT_TASKS === depName)) {
                    dependencyArray.push({
                        DEPENDENT_TASKS: depName,
                        ID: depTask._id
                    });
                } else {
                    console.log(`⚠ ${depName} already added. Skipping duplicate.`);
                }

                depName = prompt("Enter dependent task (or press Enter if none): ");
            }

            // STEP 4: Save task
            const newTask = new Task({
                TASK: taskName,
                PRIORITY: priority,
                EMPLOYEE_REQUIRED: employeeRequired,
                DEADLINE: deadline,
                DEPENDENCY: dependencyArray
            });

            await newTask.save();
            console.log(`\n✅ Task "${taskName}" added successfully!`);

        } catch (err) {
            console.log("❌ Error in adding task:", err.message);
        }
    }

    async assignTasks() {
        try {
            const taskHeap = new MaxHeap("PRIORITY");
            const employeeHeap = new MaxHeap("WORKLOAD");
            const helper = new helperFunctions();

            let unassignedTasks = [];
            let dependentTasks = [];

            // -------------------------------------------------------
            // 1) Fetch all pending tasks (not completed, not fully assigned)
            // -------------------------------------------------------
            const pendingTasks = await Task.find({
                COMPLETED: false,
                $expr: { $lt: [{ $size: "$ASSIGNED_TO" }, "$EMPLOYEE_REQUIRED"] }
            });

            if (pendingTasks.length === 0) {
                console.log("No unassigned tasks available right now!");
                return;
            }

            // Push into heap (priority-based)
            for (const t of pendingTasks) taskHeap.push(t);

            // -------------------------------------------------------
            // 2) Build dependency graph + topo order (optional use)
            // -------------------------------------------------------
            let dependencyMap = new Map();
            helper.buildDependencyMap(pendingTasks, dependencyMap);

            // -------------------------------------------------------
            // 3) Process tasks in priority order
            // -------------------------------------------------------
            const size = taskHeap.size();

            for (let cycle = 0; cycle < size; cycle++) {

                const top = taskHeap.top();  // highest priority task

                // --------------------------------------------
                // Dependency check (skip task if parent incomplete)
                // --------------------------------------------
                let dependenciesCompleted = true;

                for (const dep of top.DEPENDENCY) {
                    const parentTask = await Task.findById(dep.ID);
                    if (!parentTask || parentTask.COMPLETED === false) {
                        dependenciesCompleted = false;
                        break;
                    }
                }

                if (!dependenciesCompleted) {
                    dependentTasks.push(top.TASK);
                    taskHeap.pop();
                    continue;
                }

                // --------------------------------------------
                // Fetch eligible employees (same role + workload < 100)
                // --------------------------------------------
                const employeeData = await Employee.find({
                    "DESIGNATION.ROLE": top.TASK,
                    WORKLOAD: { $lt: 100 }
                });

                if (employeeData.length === 0) {
                    unassignedTasks.push(top.TASK);
                    taskHeap.pop();
                    continue;
                }

                // --------------------------------------------
                // Build employeeHeap with negative workload (maxheap)
                // --------------------------------------------
                employeeHeap.clear();
                for (const emp of employeeData) {
                    employeeHeap.push({ ...emp._doc, WORKLOAD: -emp.WORKLOAD });
                }

                // --------------------------------------------
                // Assign employees as many as required
                // --------------------------------------------
                let anyAssigned = false;

                // workload for this task computed ONCE
                const workLoad = helper.generateWorkload(new Date(), top.DEADLINE, top.PRIORITY);

                // fetch current assigned list ONCE
                let assignedSet = new Set(top.ASSIGNED_TO.map(a => a.NAME));
                let assignedCount = top.ASSIGNED_TO.length;
                const required = top.EMPLOYEE_REQUIRED;

                while (!employeeHeap.isEmpty() && assignedCount < required) {

                    const topEmployee = employeeHeap.top();
                    const currentWorkload = -topEmployee.WORKLOAD;

                    // skip if already assigned
                    if (assignedSet.has(topEmployee.NAME)) {
                        employeeHeap.pop();
                        continue;
                    }

                    // check workload capacity
                    if (currentWorkload + workLoad < 100) {

                        // -----------------------------
                        // Assign task to employee
                        // -----------------------------
                        await Task.updateOne(
                            { TASK: top.TASK },
                            {
                                $push: {
                                    ASSIGNED_TO: {
                                        NAME: topEmployee.NAME,
                                        ID: topEmployee._id
                                    }
                                }
                            }
                        );

                        await Employee.updateOne(
                            { _id: topEmployee._id, "DESIGNATION.ROLE": top.TASK },
                            { $set: { "DESIGNATION.$.ASSIGNED": true } }
                        );

                        await Employee.updateOne(
                            { _id: topEmployee._id, "DIVIDED_WORKLOAD.WORK": top.TASK },
                            { $set: { "DIVIDED_WORKLOAD.$.WORKLOAD": workLoad } }
                        );

                        await Employee.updateOne(
                            { _id: topEmployee._id },
                            { $set: { WORKLOAD: currentWorkload + workLoad } }
                        );

                        // update local memory
                        assignedSet.add(topEmployee.NAME);
                        assignedCount++;
                        anyAssigned = true;

                        // remove used employee
                        employeeHeap.pop();
                    }
                    else {
                        // skip this employee
                        employeeHeap.pop();
                    }
                }

                // --------------------------------------------
                // If nobody assigned at all
                // --------------------------------------------
                if (!anyAssigned) {
                    unassignedTasks.push(top.TASK);
                }

                // --------------------------------------------
                // Move to next task
                // --------------------------------------------
                taskHeap.pop();
            }

            // -------------------------------------------------------
            // 4) Final reporting
            // -------------------------------------------------------
            if (unassignedTasks.length > 0) {
                console.log("\nTasks not assigned due to lack of employees:\n");
                unassignedTasks.forEach((t, i) => console.log(`${i + 1}. ${t}`));
            } else {
                console.log("\nAll tasks were assigned successfully!");
            }

            if (dependentTasks.length > 0) {
                console.log("\nTasks not assigned due to incomplete dependencies:\n");
                dependentTasks.forEach((t, i) => console.log(`${i + 1}. ${t}`));
            }

        } catch (err) {
            console.log("Error in assigning tasks:", err);
        }
    }

    async showPendingTasks() {
        const helper = new helperFunctions();
        const dependencyMap = new Map();

        const allTasks = await Task.find();
        const pendingTasks = await Task.find({ COMPLETED: false });

        helper.buildDependencyMap(allTasks, dependencyMap);

        const tasksMap = helper.topologicalSort(allTasks, dependencyMap);
        // tasksMap → Map { taskName → orderNumber }

        console.log("\nExecution order of all tasks:\n");

        // Convert Map → Array and sort by value (order)
        const sortedTasks = Array.from(tasksMap.entries())
            .sort((a, b) => a[1] - b[1]);

        // Print in proper order
        for (let i = 0; i < sortedTasks.length; i++) {
            const [taskName, order] = sortedTasks[i];

            if (i === sortedTasks.length - 1)
                process.stdout.write(taskName);
            else
                process.stdout.write(taskName + " -> ");
        }

        console.log("\n\nPending Tasks:\n");

        const uncompleted = pendingTasks.map(t => t.TASK);
        console.log(uncompleted);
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
