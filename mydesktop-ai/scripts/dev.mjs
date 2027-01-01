import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
const children = [];
let shuttingDown = false;
let exitCode = 0;

function pipeWithPrefix(stream, prefix) {
  let buffered = "";
  stream.on("data", (chunk) => {
    buffered += chunk.toString();
    const lines = buffered.split(/\r?\n/);
    buffered = lines.pop() ?? "";
    for (const line of lines) {
      if (line.length > 0) process.stdout.write(`[${prefix}] ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buffered.length > 0) process.stdout.write(`[${prefix}] ${buffered}\n`);
  });
}

function start(name, scriptName) {
  const child = spawn(`npm run ${scriptName}`, {
    stdio: ["inherit", "pipe", "pipe"],
    env: process.env,
    shell: true,
  });

  pipeWithPrefix(child.stdout, name);
  pipeWithPrefix(child.stderr, name);

  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    if (signal) {
      exitCode = 1;
      process.stdout.write(`[dev] ${name} stopped by signal ${signal}\n`);
    } else if ((code ?? 0) !== 0) {
      exitCode = code ?? 1;
      process.stdout.write(`[dev] ${name} exited with code ${code}\n`);
    } else {
      process.stdout.write(`[dev] ${name} exited\n`);
    }
    shutdown();
  });

  children.push(child);
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(exitCode), 150);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

function getServerPort() {
  if (process.env.PORT && /^\d+$/.test(process.env.PORT)) return Number(process.env.PORT);
  const envPath = path.resolve(".env.server");
  if (!fs.existsSync(envPath)) return 8787;
  const raw = fs.readFileSync(envPath, "utf8");
  const match = raw.match(/^\s*PORT\s*=\s*(\d+)\s*$/m);
  if (!match) return 8787;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 8787;
}

function isPortListening(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    const done = (result) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(700);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

const serverPort = getServerPort();
if(!Number.isInteger(serverPort)||serverPort<1||serverPort>65535)throw new Error("Invalid backend port");
process.env.PORT=String(serverPort);
process.env.MYDESKTOP_API_PORT=String(serverPort);
const serverAlreadyRunning = await isPortListening(serverPort);
if (serverAlreadyRunning) {
  let health;try{const response=await fetch(`http://127.0.0.1:${serverPort}/api/health`,{signal:AbortSignal.timeout(1500)});health=await response.json();}catch{}
  if(health?.service!=="mydesktop")throw new Error(`Port ${serverPort} is occupied by another service; stop it or change PORT in .env.server.`);
  process.stdout.write(`[dev] MyDesktop backend already running on port ${serverPort}, skip dev:server\n`);
} else {
  start("server", "dev:server");
}
start("client", "dev:client");
