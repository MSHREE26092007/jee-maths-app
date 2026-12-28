// Run on the deployment computer with an approved LiveKit project and Vercel CLI session.
// This uses the previously staged ApexJEE source, with no local credentials in the build.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const team = "mshree26092007s-projects";
const project = "apexjee-maths";
const domain = project + ".vercel.app";
const work = "/workspace/scratch";
const lkDir = work + "/live-check/lkcli";
const vcPath = "/tmp/apex-vercel-cli/node_modules/.bin/vercel";
const stop = (message) => { console.error(message); process.exit(1); };
const read = (file) => readFileSync(file, "utf8").trim();

function owned(path) {
  const s = statSync(realpathSync(path));
  if (s.uid !== process.getuid() || (s.mode & 0o022)) stop("Check ownership and permissions of local deployment tools.");
  return path;
}
function run(program, args, label, options = {}) {
  const child = spawnSync(program, args, {
    encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 8000000,
    timeout: 600000, ...options,
  });
  // Provider errors can contain credentials. Only display local diagnostic labels.
  if (child.status !== 0) stop(label);
  return child.stdout;
}
async function deploy() {
  if (process.argv[2] !== "--production") stop("Use --production to connect the classroom and redeploy ApexJEE.");
  const release = read(work + "/vercel-current-dir");
  const stage = realpathSync(resolve(read(release + "/permanent-dir"), project));
  if (!stage.startsWith(work + "/") || JSON.parse(read(stage + "/.vercel/project.json")).projectName !== project)
    stop("The ApexJEE production staging directory was not found.");
  const vercel = existsSync(vcPath) ? owned(vcPath) : "vercel";
  const vc = (args, label, input) => run(vercel, [...args, "--scope", team], label, {cwd: stage, input});
  const api = (path) => JSON.parse(vc(["api", path],
    "Vercel API request failed. Check the project permissions and production settings."));
  const meta = api("/v9/projects/" + project);
  if (meta.name !== project || meta.id !== JSON.parse(read(stage + "/.vercel/project.json")).projectId)
    stop("Unexpected Vercel project.");
  const staged = JSON.parse(read(stage + "/../deploy.json")).deployment;
  const active = api("/v13/deployments/" + domain);
  if (!staged?.id || active.id !== staged.id || active.readyState !== "READY")
    stop("The live release changed. No older build was deployed.");
  const endpoint = "/v10/projects/" + meta.id + "/env";
  const names = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"];
  const configured = () => new Set(api(endpoint).envs.filter(e => e.target?.includes("production")).map(e => e.key));
  const before = configured();
  if (names.some(n => before.has(n))) stop("LiveKit settings already exist. Nothing was overwritten. Review Production in Vercel.");
  const lk = owned(lkDir + "/lk");
  const options = {cwd: lkDir, env: { ...process.env, HOME: lkDir + "/auth", LK_NO_SKILLS_PROMPT: "1" }};
  for (const name of names) delete options.env[name];
  const list = () => run(lk, ["project", "list", "--legacy-auth", "--json"],
    "Could not read the approved LiveKit project.", options).trim();
  let raw = list();
  if (!raw.startsWith("[") || raw === "[]") {
    console.log("No local approval was saved. Approve your ApexJEE project using the LiveKit link.");
    run(lk, ["cloud", "auth", "--legacy-auth"], "LiveKit approval did not complete.", { ...options, stdio: "inherit" });
    raw = list();
  }
  const projects = JSON.parse(raw);
  if (!Array.isArray(projects) || projects.length !== 1) stop("Expected exactly one approved LiveKit project.");
  const account = Object.fromEntries(Object.entries(projects[0]).map(([k,v]) => [k.toLowerCase().replaceAll("_",""),v]));
  const values = [account.url, account.apikey, account.apisecret];
  if (values.some(v => typeof v !== "string" || !v.trim()) || !/^wss:\/\/[a-z0-9.-]+\.livekit\.cloud\/?$/i.test(account.url))
    stop("Expected a LiveKit Cloud URL and a complete project key.");
  run(lk, ["room", "list", "--legacy-auth", "--project", account.name],
    "LiveKit did not confirm access. Vercel is unchanged.", options);
  console.log("LiveKit verified. Saving three production-only settings.");
  // Pass each secret through stdin so it never appears in process arguments or logs.
  for (const [i, key] of names.entries()) {
    vc(["env", "add", key, "--environment", "production", "--sensitive", "--yes", "--non-interactive"],
      "Could not save " + key + ". Review production settings before retrying.", values[i]);
  }
  const saved = configured();
  if (!names.every(n => saved.has(n))) stop("Verify the three production settings in Vercel before deploying.");
  console.log("Settings saved. Rebuilding the staged production site.");
  const result = JSON.parse(vc(["deploy", "--prod", "--yes", "--non-interactive", "--json"],
    "The production build did not complete. Check Vercel Deployments."));
  const d = result.deployment;
  if (!d?.id || d.readyState !== "READY" || d.environment !== "production") stop("Check build status in Vercel.");
  for (let i = 0; i < 8; i++) {
    const current = api("/v13/deployments/" + domain);
    if (current.id === d.id && current.readyState === "READY") {
      console.log("Production ready at https://" + domain + "/live");
      console.log("Join as teacher and student to verify the LiveKit label, media, replay and attendance.");
      return;
    }
    await sleep(3000);
  }
  stop("The release was built. Check the production domain assignment in Vercel.");
}
deploy().catch(() => stop("Setup stopped. Check the original Cloud workspace, linked project and CLI sessions. Keep all credentials private."));
