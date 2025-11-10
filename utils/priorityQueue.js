import PromptSync from "prompt-sync";
const prompt = PromptSync();

class MaxHeap {
    constructor(key) {
        this.heapArray = []; // store heap elements
        this.key = key;      // comparison key (e.g., "PRIORITY" or "WORKLOAD")
    }

    // Check if heap is empty
    isEmpty() {
        return this.heapArray.length === 0;
    }

    size() {
        const size = this.heapArray.length;
        return size;
    }

    clear() {
        while (!this.isEmpty()) {
            this.heapArray.pop();
        }
    }

    // Push new element and maintain max heap property
    push(element) {
        this.heapArray.push(element);
        let child = this.heapArray.length - 1;
        let parent = Math.floor((child - 1) / 2);

        // Bubble up
        while (
            parent >= 0 &&
            this.heapArray[parent][this.key] < this.heapArray[child][this.key]
        ) {
            [this.heapArray[parent], this.heapArray[child]] = [
                this.heapArray[child],
                this.heapArray[parent],
            ];
            child = parent;
            parent = Math.floor((child - 1) / 2);
        }
    }

    // Remove and return the maximum element
    pop() {
        if (this.isEmpty()) return null;

        const max = this.heapArray[0];
        const lastElement = this.heapArray.pop();

        if (!this.isEmpty()) {
            this.heapArray[0] = lastElement;
            this._heapifyDown(0);
        }

        return max;
    }

    // Return the maximum element without removing it
    top() {
        if (!this.isEmpty()) {
            return this.heapArray[0];
        } else {
            console.log("Heap is empty!");
            return null;
        }
    }

    // Build max heap from array (optional)
    heapify() {
        const n = this.heapArray.length;
        for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
            this._heapifyDown(i);
        }
    }

    // Heapify-down from index i
    _heapifyDown(i) {
        const n = this.heapArray.length;
        while (true) {
            const left = 2 * i + 1;
            const right = 2 * i + 2;
            let largest = i;

            if (
                left < n &&
                this.heapArray[left][this.key] > this.heapArray[largest][this.key]
            ) {
                largest = left;
            }

            if (
                right < n &&
                this.heapArray[right][this.key] > this.heapArray[largest][this.key]
            ) {
                largest = right;
            }

            if (largest === i) break;

            [this.heapArray[i], this.heapArray[largest]] = [
                this.heapArray[largest],
                this.heapArray[i],
            ];
            i = largest;
        }
    }

    // Heap sort (ascending order)
    heapSort() {
        const n = this.heapArray.length;
        for (let i = n; i > 0; i--) {
            this._heapifyDown(0);
            [this.heapArray[0], this.heapArray[i - 1]] = [
                this.heapArray[i - 1],
                this.heapArray[0],
            ];
        }
    }
}

export default MaxHeap;
