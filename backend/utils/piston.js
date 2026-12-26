import ApiError from "./ApiError.js";

export const pistonLanguages = { c: "c", cpp: "c++", java: "java", go: "go" };
const fileNames = {
  c: "main",
  cpp: "main",
  java: "Main",
  go: "main",
};

const MAX_ACTIVE = 1; // runs at once
const MAX_WAITING = 3; // runs allowed to wait
let active = 0;
const waiting = [];

const acquire = async () => {
  if (active < MAX_ACTIVE) {
    active++;
    return;
  }
  if (waiting.length >= MAX_WAITING) {
    throw new ApiError(429, "Server is busy. Try again in a few seconds.");
  }
  await new Promise((resolve) => waiting.push(resolve)); // pause here
};

const release = () => {
  const next = waiting.shift();
  if (next)
    next(); // pass the slot on
  else active--;
};

export const runWithPiston = async (language, code, stdin = "") => {
  await acquire();

  let result;
  try {
    const res = await fetch(`${process.env.PISTON_URL}/api/v2/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: pistonLanguages[language],
        version: "*",
        files: [{ name: fileNames[language], content: code }],
        stdin,
      }),
      signal: AbortSignal.timeout(30000),
    });
    result = await res.json();
    if (!res.ok) throw new Error(result.message);
  } catch (error) {
    console.error("Piston error:", error.message);
    throw new ApiError(502, "Code execution service is unavailable");
  } finally {
    release();
  }

  const { compile, run } = result;
  if (compile && compile.code !== 0) {
    return {
      output: compile.output || "Compilation failed or timed out",
      memory: null,
      cpuTime: null,
    };
  }

  let output = run.output.replace(
    /Sandbox keeper received fatal signal \d+\n?/g,
    "",
  );
  if (run.signal === "SIGKILL") {
    output += "\nExecution stopped: time or memory limit exceeded";
  }

  return {
    output,
    memory: run.memory != null ? Math.round(run.memory / 1024) : null,
    cpuTime: run.cpu_time != null ? run.cpu_time / 1000 : null,
  };
};
