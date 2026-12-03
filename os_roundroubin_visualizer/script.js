const DATA = {
    1: [
        { id: "P1", arrival: 0, burst: 5 },
        { id: "P2", arrival: 1, burst: 3 },
        { id: "P3", arrival: 2, burst: 4 },
        { id: "P4", arrival: 3, burst: 2 }
    ],

    2: [
        { id: "P1", arrival: 0, burst: 5 },
        { id: "P2", arrival: 1, burst: 4 },
        { id: "P3", arrival: 2, burst: 3 },
        { id: "P4", arrival: 3, burst: 2 }
    ]
};

let sim = null;
let step = 0;
let timer = null;

const $ = id => document.getElementById(id);


// SCHEDULING ALGORITHM
function makeSimulation(input, quantum, overhead) {

    const processes = input.map(p => ({ ...p }));

    const remaining = {};
    processes.forEach(p => {
        remaining[p.id] = p.burst;
    });

    const firstStart = {};
    const completion = {};
    const ready = [];
    const events = [];

    let time = 0;
    let arrivalIndex = 0;
    let lastProcess = null;
    let switches = 0;

    function arrivals() {
        while (
            arrivalIndex < processes.length &&
            processes[arrivalIndex].arrival <= time
        ) {
            ready.push(processes[arrivalIndex].id);
            arrivalIndex++;
        }
    }

    function snapshot(event) {
        events.push({
            ...event,
            time,
            ready: [...ready],
            remaining: { ...remaining },
            completion: { ...completion },
            running: event.type === "run" ? event.id : null
        });
    }

    while (Object.keys(completion).length < processes.length) {

        arrivals();

        // CPU IDLE
        if (ready.length === 0) {

            if (arrivalIndex < processes.length) {

                const next = processes[arrivalIndex].arrival;

                if (next > time) {
                    const start = time;
                    time = next;

                    arrivals();

                    snapshot({
                        type: "idle",
                        id: "IDLE",
                        start,
                        end: time
                    });
                }
            }

            continue;
        }

        const current = ready.shift();

        // CONTEXT SWITCH
        if (lastProcess !== null && current !== lastProcess) {

            switches++;

            if (overhead > 0) {

                const start = time;

                time += overhead;

                arrivals();

                snapshot({
                    type: "cs",
                    id: "CS",
                    start,
                    end: time,
                    selected: current
                });
            }
        }

        if (firstStart[current] === undefined) {
            firstStart[current] = time;
        }

        // EXECUTE PROCESS
        const start = time;

        const duration = Math.min(
            quantum,
            remaining[current]
        );

        time += duration;
        remaining[current] -= duration;

        arrivals();

        const finished = remaining[current] === 0;

        if (finished) {
            completion[current] = time;
        } else {
            ready.push(current);
        }

        snapshot({
            type: "run",
            id: current,
            start,
            end: time,
            finished
        });

        lastProcess = current;
    }

    // CALCULATE RESULTS
    const results = processes.map(p => {

        const tat = completion[p.id] - p.arrival;

        return {
            id: p.id,
            CT: completion[p.id],
            TAT: tat,
            WT: tat - p.burst,
            RT: firstStart[p.id] - p.arrival
        };
    });

    const average = key =>
        results.reduce((sum, p) => sum + p[key], 0) /
        results.length;

    const totalBurst = processes.reduce(
        (sum, p) => sum + p.burst, 0
    );

    return {
        processes,
        events,
        results,

        avgTAT: average("TAT"),
        avgWT: average("WT"),
        avgRT: average("RT"),

        switches,
        overheadTime: switches * overhead,
        totalTime: time,

        efficiency: totalBurst / time * 100,

        quantum,
        overhead
    };
}


// BUILD SIMULATION
function build() {

    stopPlay();

    const activity = Number($("activity").value);
    const quantum = Number($("quantum").value);

    let overhead = Number($("overhead").value);

    if (
        !Number.isInteger(quantum) ||
        quantum < 1 ||
        !Number.isInteger(overhead) ||
        overhead < 0
    ) {
        alert("Enter a positive whole-number quantum and non-negative overhead.");
        return;
    }

    if (activity === 1) {
        overhead = 0;
        $("overhead").value = 0;
    }

    sim = makeSimulation(
        DATA[activity],
        quantum,
        overhead
    );

    step = 0;

    $("settingHint").textContent =
        activity === 1
        ? "Activity 1: Context-switch overhead is disabled."
        : "Activity 2: Context-switch overhead is 1 ms (use the assignment setting).";

    render();
}


// CURRENT SNAPSHOT
function currentSnapshot() {
    return step === 0 ? null : sim.events[step - 1];
}


// DISPLAY SIMULATION
function render() {

    if (!sim) return;

    const snap = currentSnapshot();

    const shownEvents = sim.events.slice(0, step);

    const finished = step === sim.events.length;

    $("statePill").textContent =
        finished ? "Completed" :
        step === 0 ? "Ready" : "Running";

    $("stepCounter").textContent =
        `Step ${step} / ${sim.events.length}`;

    $("progressBar").style.width =
        `${step / sim.events.length * 100}%`;


    // CPU DISPLAY
    if (!snap) {

        $("cpuProcess").textContent = "-";
        $("cpuDetail").textContent = "Press Play or Next to start";

        $("readyQueue").innerHTML =
            "Processes arrive at their arrival times";

    } else {

        $("cpuProcess").textContent = snap.id;

        $("cpuDetail").textContent =
            snap.type === "run"
            ? `Executing from ${snap.start} to ${snap.end} ms`
            : snap.type === "cs"
            ? `Context switch: ${snap.start} to ${snap.end} ms`
            : `CPU idle: ${snap.start} to ${snap.end} ms`;

        $("readyQueue").innerHTML =
            snap.ready.length
            ? snap.ready.map(id =>
                `<span class="queue-chip ${id.toLowerCase()}">${id}</span>`
              ).join("")
            : "Ready queue is empty";
    }


    // GANTT CHART
    $("gantt").innerHTML =
        shownEvents.length
        ? shownEvents.map((e, i) => {

            return `
                <div class="gantt-block ${e.id.toLowerCase()} ${i === step - 1 ? "current" : ""}"
                     style="width:${Math.max(55, (e.end - e.start) * 62)}px">

                    ${e.id}

                    <small>
                        ${e.start} - ${e.end} ms
                    </small>

                </div>
            `;

        }).join("")
        : "Press Play or Next to build the timeline.";


    $("timeScale").innerHTML =
        shownEvents.map(e =>
            `<span style="width:${Math.max(55, (e.end - e.start) * 62)}px">
                ${e.start}
            </span>`
        ).join("") +
        (shownEvents.length
            ? `<span>${shownEvents[shownEvents.length - 1].end}</span>`
            : "");


    // PROCESS TABLE
    const remaining = snap
        ? snap.remaining
        : Object.fromEntries(
            sim.processes.map(p => [p.id, p.burst])
        );

    const completed = snap ? snap.completion : {};

    const active = snap ? snap.running : null;

    const arrivedIds = new Set(
        sim.processes
            .filter(p => p.arrival <= (snap ? snap.time : 0))
            .map(p => p.id)
    );

    $("processRows").innerHTML =
        sim.processes.map(p => {

            let status =
                completed[p.id] !== undefined ? "Completed" :
                active === p.id ? "Running" :
                arrivedIds.has(p.id) ? "Ready / Waiting" :
                "Not arrived";

            return `
                <tr>
                    <td><b>${p.id}</b></td>
                    <td>${p.arrival}</td>
                    <td>${p.burst}</td>
                    <td>${remaining[p.id]}</td>
                    <td class="status">${status}</td>
                    <td>${completed[p.id] ?? "-"}</td>
                </tr>
            `;

        }).join("");


    // FINAL RESULTS
    if (finished) {
        showFinalResults();
    } else {

        $("metrics").innerHTML = `
            <div class="metric">Average TAT: -</div>
            <div class="metric">Average WT: -</div>
            <div class="metric">Average RT: -</div>
            <div class="metric">Context Switches: -</div>
            <div class="metric">Total Overhead: -</div>
            <div class="metric">CPU Efficiency: -</div>
        `;

        $("resultRows").innerHTML = `
            <tr>
                <td colspan="5">
                    Final results appear when simulation finishes.
                </td>
            </tr>
        `;
    }


    // BUTTON STATES
    $("prevBtn").disabled = step === 0;
    $("nextBtn").disabled = finished;
    $("playBtn").disabled = finished;
    $("finishBtn").disabled = finished;

    $("playBtn").textContent = "Play";
}


// SHOW FINAL PERFORMANCE
function showFinalResults() {

    $("metrics").innerHTML = `
        <div class="metric">
            Average TAT
            <strong>${sim.avgTAT.toFixed(2)} ms</strong>
        </div>

        <div class="metric">
            Average WT
            <strong>${sim.avgWT.toFixed(2)} ms</strong>
        </div>

        <div class="metric">
            Average RT
            <strong>${sim.avgRT.toFixed(2)} ms</strong>
        </div>

        <div class="metric">
            Context Switches
            <strong>${sim.switches}</strong>
        </div>

        <div class="metric">
            Total Overhead
            <strong>${sim.overheadTime} ms</strong>
        </div>

        <div class="metric">
            CPU Efficiency
            <strong>${sim.efficiency.toFixed(2)}%</strong>
        </div>
    `;

    $("resultRows").innerHTML =
        sim.results.map(p => `
            <tr>
                <td>${p.id}</td>
                <td>${p.CT}</td>
                <td>${p.TAT}</td>
                <td>${p.WT}</td>
                <td>${p.RT}</td>
            </tr>
        `).join("");
}


// NEXT STEP
function next() {

    if (sim && step < sim.events.length) {
        step++;
        render();
    }
}


// PREVIOUS STEP
function previous() {

    stopPlay();

    if (step > 0) {
        step--;
        render();
    }
}


// STOP ANIMATION
function stopPlay() {

    if (timer) {
        clearInterval(timer);
    }

    timer = null;

    if ($("playBtn")) {
        $("playBtn").textContent = "Play";
    }
}


// PLAY AND PAUSE
function togglePlay() {

    if (!sim) return;

    if (timer) {
        stopPlay();
        return;
    }

    if (step >= sim.events.length) return;

    $("playBtn").textContent = "Pause";

    timer = setInterval(() => {

        if (step < sim.events.length) {
            step++;
            render();
        }

        if (step >= sim.events.length) {
            stopPlay();
        }

    }, Number($("speed").value));
}


// RESET
function reset() {

    stopPlay();

    step = 0;

    if (sim) {
        render();
    }
}


// COMPARE QUANTUM VALUES
function compare() {

    const activity = Number($("activity").value);

    const quantumValues =
        activity === 1 ? [2, 3] : [2, 4];

    const overhead =
        activity === 1 ? 0 : 1;

    const a = makeSimulation(
        DATA[activity],
        quantumValues[0],
        overhead
    );

    const b = makeSimulation(
        DATA[activity],
        quantumValues[1],
        overhead
    );

    const rows = [
        ["Average Turnaround", a.avgTAT, b.avgTAT, "ms"],
        ["Average Waiting", a.avgWT, b.avgWT, "ms"],
        ["Average Response", a.avgRT, b.avgRT, "ms"],
        ["Context Switches", a.switches, b.switches, ""],
        ["Total Overhead", a.overheadTime, b.overheadTime, "ms"],
        ["CPU Efficiency", a.efficiency, b.efficiency, "%"]
    ];

    $("comparison").innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>Measurement</th>
                    <th>Quantum ${quantumValues[0]} ms</th>
                    <th>Quantum ${quantumValues[1]} ms</th>
                </tr>
            </thead>

            <tbody>
                ${rows.map(r => `
                    <tr>
                        <td>${r[0]}</td>
                        <td>${Number(r[1]).toFixed(2)} ${r[3]}</td>
                        <td>${Number(r[2]).toFixed(2)} ${r[3]}</td>
                    </tr>
                `).join("")}
            </tbody>
        </table>
    `;
}


// ACTIVITY CHANGE
$("activity").addEventListener("change", () => {

    const activity = Number($("activity").value);

    $("quantum").value = 2;
    $("overhead").value = activity === 1 ? 0 : 1;

    stopPlay();

    sim = null;
    step = 0;

    $("cpuProcess").textContent = "-";
    $("cpuDetail").textContent = "Build a simulation to begin";

    $("readyQueue").textContent = "No processes waiting";

    $("gantt").textContent = "Gantt chart will appear here.";
    $("timeScale").innerHTML = "";

    $("processRows").innerHTML = "";
    $("resultRows").innerHTML = "";
    $("comparison").innerHTML = "";

    $("metrics").innerHTML = `
        <div class="metric">Average TAT: -</div>
        <div class="metric">Average WT: -</div>
        <div class="metric">Average RT: -</div>
        <div class="metric">Context Switches: -</div>
        <div class="metric">Total Overhead: -</div>
        <div class="metric">CPU Efficiency: -</div>
    `;

    $("stepCounter").textContent = "Step 0 / 0";
    $("progressBar").style.width = "0%";
    $("statePill").textContent = "Not started";

    $("prevBtn").disabled = true;
    $("playBtn").disabled = true;
    $("nextBtn").disabled = true;
    $("finishBtn").disabled = true;
});


// BUTTON EVENTS
$("startBtn").addEventListener("click", build);
$("resetBtn").addEventListener("click", reset);
$("prevBtn").addEventListener("click", previous);
$("nextBtn").addEventListener("click", next);
$("playBtn").addEventListener("click", togglePlay);

$("finishBtn").addEventListener("click", () => {

    stopPlay();

    if (sim) {
        step = sim.events.length;
        render();
    }
});

$("compareBtn").addEventListener("click", compare);