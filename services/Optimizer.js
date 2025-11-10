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

    for (const task of tasksArray) {
      for (const dependency of task.DEPENDENCY) {
        if (!dependencyMap.has(dependency.DEPENDENT_TASKS)) {
          dependencyMap.set(dependency.DEPENDENT_TASKS, []);
        }
        dependencyMap.get(dependency.DEPENDENT_TASKS).push(task.TASK);
      }
    }

    // // Optional: print nicely
    // for (const [key, dependents] of dependencyMap) {
    //   console.log(`${key} → ${dependents.join(", ")}`);
    // }

    return dependencyMap; // useful for future logic
  }

  topologicalSort(tasksArray, dependencyMap) {
    const inDegree = new Map();

    // Initialize all tasks with 0 in-degree
    for (const task of tasksArray) {
      inDegree.set(task.TASK, 0);
    }

    // Calculate in-degree for each node
    for (const [key, dependents] of dependencyMap) {
      for (const dependent of dependents) {
        inDegree.set(dependent, inDegree.get(dependent) + 1);
      }
    }

    // Initialize queue with tasks having in-degree 0
    const queue = new Queue();
    for (const [task, degree] of inDegree) {
      if (degree === 0) queue.enqueue(task);
    }

    let result = new Map();
    let uniqueID = 0;

    // Process queue
    while (!queue.isEmpty()) {
      const current = queue.dequeue();
      result.set(current, uniqueID++);

      if (dependencyMap.has(current)) {
        for (const dependent of dependencyMap.get(current)) {
          inDegree.set(dependent, inDegree.get(dependent) - 1);
          if (inDegree.get(dependent) === 0) {
            queue.enqueue(dependent);
          }
        }
      }
    }

    // Check if topological sort possible (no cycles)
    if (result.size !== tasksArray.length) {
      console.log("Cycle detected or invalid dependency!");
      return [];
    }

    // for (const [key, value] of result) {
    //   console.log(`${key} -> ${value}`);
    // }
    
    return result;
  }

}

export default helperFunctions