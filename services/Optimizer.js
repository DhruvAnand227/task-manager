import Queue from "../utils/Queue.js";

class helperFunctions {
  daysBetween(date1, date2) {
    const d1 = new Date(date1);
    const d2 = new Date(date2);
    return Math.abs((d2 - d1) / (1000 * 60 * 60 * 24));
  }

  generateWorkload(todaysDate, deadlineDate, taskPriority) {
    const timeLeft = this.daysBetween(todaysDate, deadlineDate);

    let timePrioRatio = timeLeft / taskPriority;
    let count = 1;

    if (timePrioRatio >= 100) {
      timePrioRatio = (timePrioRatio / 100) + 10;
      count += timePrioRatio;
    }

    let diff = 100 - timePrioRatio;

    const netRatio = diff / 10;
    const addedPercent = netRatio * 0.4;

    const finalWorkload = (netRatio * addedPercent) / count;

    return Math.max(Number(finalWorkload.toFixed(0)), 2);
  }

  buildDependencyMap(tasksArray, dependencyMap) {

    // Step 1: Add ALL tasks as keys (even those with no dependents)
    for (const task of tasksArray) {
      if (!dependencyMap.has(task.TASK)) {
        dependencyMap.set(task.TASK, []);
      }
    }

    // Step 2: Build edges: dependency → dependent
    for (const task of tasksArray) {
      for (const dependency of task.DEPENDENCY) {

        const parent = dependency.DEPENDENT_TASKS;  // parent task
        const child = task.TASK;                    // this task depends on parent

        if (!dependencyMap.has(parent)) {
          dependencyMap.set(parent, []);
        }

        // avoid duplicates
        if (!dependencyMap.get(parent).includes(child)) {
          dependencyMap.get(parent).push(child);
        }
      }
    }

    return dependencyMap;
  }

  topologicalSort(tasksArray, dependencyMap) {
    const inDegree = new Map();

    // Initialize all nodes with 0 in-degree
    for (const task of tasksArray) {
      inDegree.set(task.TASK, 0);
    }

    // Count in-degrees
    for (const [task, dependents] of dependencyMap) {
      for (const dependent of dependents) {
        inDegree.set(dependent, inDegree.get(dependent) + 1);
      }
    }

    // Queue of nodes with 0 in-degree
    const queue = new Queue();
    for (const [task, deg] of inDegree) {
      if (deg === 0) queue.enqueue(task);
    }

    const result = new Map();
    let order = 1;

    // BFS (Kahn's Algorithm)
    while (!queue.isEmpty()) {
      const curr = queue.dequeue();
      result.set(curr, order++);

      if (dependencyMap.has(curr)) {
        for (const dependent of dependencyMap.get(curr)) {
          inDegree.set(dependent, inDegree.get(dependent) - 1);

          if (inDegree.get(dependent) === 0) {
            queue.enqueue(dependent);
          }
        }
      }
    }

    // If missing nodes → cycle or incomplete graph
    if (result.size !== inDegree.size) {
      console.log("Cycle detected or invalid dependency!");
      return new Map();
    }

    return result;
  }

}

export default helperFunctions