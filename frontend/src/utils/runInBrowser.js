import { transform } from "sucrase";

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
const RUN_LIMIT = 5000; // ms, counted after the runtime has loaded
const LOAD_LIMIT = 60000;
const MAX_OUTPUT = 65536;

// Runs inside a worker, inside a sandboxed iframe
const workerSource = `
let py;
let sent = 0;
const out = (text) => {
  if (sent >= ${MAX_OUTPUT}) return;
  const part = String(text).slice(0, ${MAX_OUTPUT} - sent);
  sent += part.length;
  postMessage({ type: "out", text: part });
};
const show = (v) => {
  if (typeof v === "string") return v;
  if (v instanceof Error) return v.name + ": " + v.message;
  try { return JSON.stringify(v) ?? String(v); } catch { return String(v); }
};

async function runJs(code, stdin) {
  const lines = stdin ? stdin.split("\\n") : [];
  self.input = self.prompt = () => lines.shift() ?? "";
  for (const m of ["log", "info", "warn", "error"]) {
    console[m] = (...args) => out(args.map(show).join(" ") + "\\n");
  }

  // wait for timers before finishing
  const pending = new Set();
  const realSet = setTimeout.bind(self);
  const realClear = clearTimeout.bind(self);
  self.setTimeout = (fn, ms, ...args) => {
    const id = realSet(() => { pending.delete(id); fn(...args); }, ms);
    pending.add(id);
    return id;
  };
  self.clearTimeout = (id) => { pending.delete(id); realClear(id); };

  const AsyncFunction = (async () => {}).constructor;
  await new AsyncFunction(code)();
  do { await new Promise((r) => realSet(r, 20)); } while (pending.size);
}

async function runPython(code, stdin) {
  py.setStdout({ batched: (s) => out(s + "\\n") });
  py.setStderr({ batched: (s) => out(s + "\\n") });
  const ns = py.globals.get("dict")();
  ns.set("_stdin", stdin);
  py.runPython("import sys, io; sys.stdin = io.StringIO(_stdin); del _stdin", { globals: ns });
  ns.set("__name__", "__main__");
  try {
    await py.runPythonAsync(code, { globals: ns });
  } finally {
    py.runPython("import sys; sys.stdout.flush(); sys.stderr.flush()");
    ns.destroy();
  }
}

onmessage = async ({ data: { language, code, stdin } }) => {
  sent = 0;
  try {
    if (language === "python" && !py) {
      importScripts("${PYODIDE}");
      py = await loadPyodide();
    }
    postMessage({ type: "started" });
    if (language === "python") await runPython(code, stdin);
    else await runJs(code, stdin);
  } catch (error) {
    if (language === "python") {
  const start = error.message.indexOf('File "<exec>"');
  out(start >= 0 ? error.message.slice(start) : error.message);
} else {
  out(show(error));
}
  }
  postMessage({ type: "done" });
};
`;

const frameHtml = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: https://cdn.jsdelivr.net; worker-src blob:; connect-src https://cdn.jsdelivr.net">
<script>
const url = URL.createObjectURL(new Blob([${JSON.stringify(workerSource).replace(/</g, "\\u003c")}], { type: "text/javascript" }));
const worker = new Worker(url);
worker.onmessage = (e) => parent.postMessage(e.data, "*");
worker.onerror = (e) => parent.postMessage({ type: "crash", text: e.message || "Runner failed to start" }, "*");
onmessage = (e) => worker.postMessage(e.data);
parent.postMessage({ type: "ready" }, "*");
<\/script>`;

const frames = {}; // one per runtime, so Python stays loaded

function createFrame() {
  const frame = document.createElement("iframe");
  frame.sandbox = "allow-scripts"; // never add allow-same-origin
  frame.style.display = "none";
  frame.ready = new Promise((resolve) => {
    const onReady = (e) => {
      if (e.source === frame.contentWindow && e.data?.type === "ready") {
        window.removeEventListener("message", onReady);
        resolve();
      }
    };
    window.addEventListener("message", onReady);
  });
  frame.srcdoc = frameHtml;
  document.body.appendChild(frame);
  return frame;
}

export async function runInBrowser(language, code, stdin = "") {
  if (language === "typescript") {
    try {
      code = transform(code, { transforms: ["typescript"] }).code;
    } catch (error) {
      return error.message;
    }
  }

  const key = language === "python" ? "python" : "js";
  const frame = (frames[key] ??= createFrame());
  await frame.ready;

  return new Promise((resolve) => {
    let output = "";
    let timer;
    let started = false;

    const finish = (extra = "", destroy = false) => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      // JS always gets a fresh sandbox; Python only after a failure
      if (destroy || key === "js") {
        frame.remove();
        delete frames[key];
      }
      resolve((output.slice(0, MAX_OUTPUT) + extra).trim());
    };

    const onMessage = (e) => {
      if (e.source !== frame.contentWindow) return;
      const { type, text } = e.data || {};
      if (type === "out" && output.length < MAX_OUTPUT) {
        output += String(text).slice(0, MAX_OUTPUT);
      }
      if (type === "started" && !started) {
        started = true;
        clearTimeout(timer);
        timer = setTimeout(
          () => finish("\nExecution timed out (5s limit)", true),
          RUN_LIMIT,
        );
      }
      if (type === "done") finish();
      if (type === "crash") finish(text, true);
    };

    window.addEventListener("message", onMessage);
    timer = setTimeout(
      () => finish("Could not load the runtime", true),
      LOAD_LIMIT,
    );
    frame.contentWindow.postMessage({ language, code, stdin }, "*");
  });
}
