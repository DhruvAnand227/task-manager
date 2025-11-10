import promptSync from "prompt-sync";
import TaskManagerMethods from "../services/taskManager.js";  // ✅ default import
import "../database_connection.js";  // 🧠 make sure DB connected before using models

const prompt = promptSync();
const manager = new TaskManagerMethods();  // ✅ create instance

export default async function showMenu() {
  while (true) {
    console.log("\n=== Office Task Manager ===");
    console.log("1. Add Employee");
    console.log("2. Add Task");
    console.log("3. Assign Tasks");
    console.log("4. Show Pending Tasks");
    console.log("5. Mark Task Complete");
    console.log("6. Exit");

    const choice = prompt("Enter choice: ");

    if (choice === "1") await manager.addEmployee();
    else if (choice === "2") await manager.addTask();
    else if (choice === "3") await manager.assignTasks();
    else if (choice === "4") await manager.showPendingTasks();
    else if (choice === "5") await manager.markComplete();
    else if (choice === "6") {
      console.log("Exiting Task Manager...");
      break;
    } else {
      console.log("Invalid choice!");
    }
  }
}
