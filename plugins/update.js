// ═══════════════════════════════════════════════════════════════
//   .checkupdate — what is new / fixed (from UPDATE.md in your repo) + which files changed
//   .update      — download the new and changed files, keep a backup, install packages, restart
//   .update rollback — put the previous files back
//
//   You write the news yourself in a file called UPDATE.md in the repo (see the example at the end):
//       # v1.2.0
//       ## New
//       - TikTok downloader
//       ## Fixed
//       - Antilink bypass
//   Files are compared by their git hash, so no git and no stored version is needed.
//   Never touched: .env, node_modules, .git, the session folder, the data folder, UPDATE.md itself.
// ═══════════════════════════════════════════════════════════════
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { sendInteractive } from "../lib/buttons.js";
import { smallCaps } from "../lib/utils.js";

const execFileAsync = promisify(execFile);
const FOOTER = "⚡ " + smallCaps("powered by danger boy md");
const SHOW = 12;          // files listed per group
const KEEP_BACKUPS = 3;
const DEFAULT_REPO = "realdangerboy/DANGER-BOY-MD";
const DEFAULT_BRANCH = "main";
const NOTES_FILE = "UPDATE.md";
let busy = false;

const row = text => "├ ᪬⃝⃟⃢🐺 " + text;
const root = path.resolve(".");

// ─── GitHub ─────────────────────────────────────────────────────
function settings() {
  const repo = String(process.env.UPDATE_REPO || "").trim()
    .replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "");
  return { repo: /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : DEFAULT_REPO, branch: String(process.env.UPDATE_BRANCH || DEFAULT_BRANCH).trim(), token: String(process.env.GITHUB_TOKEN || "").trim() };
}

const headers = (token, accept) => ({
  "User-Agent": "danger-boy-md-updater",
  Accept: accept || "application/vnd.github+json",
  ...(token ? { Authorization: "Bearer " + token } : {})
});

async function github(url, token) {
  const response = await fetch(url, { headers: headers(token), signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) throw new Error("Repo or branch not found (private repo? set GITHUB_TOKEN)");
  if (response.status === 403 || response.status === 429) throw new Error("GitHub rate limit reached. Set GITHUB_TOKEN or try later");
  if (!response.ok) throw new Error("GitHub replied HTTP " + response.status);
  return response.json();
}

// ─── Comparing ──────────────────────────────────────────────────
const blobHash = buffer => crypto.createHash("sha1").update("blob " + buffer.length + "\0").update(buffer).digest("hex");
// the same file with Windows line endings must not count as a change
const sameFile = (buffer, hash) => blobHash(buffer) === hash || blobHash(Buffer.from(buffer.toString("latin1").replace(/\r\n/g, "\n"), "latin1")) === hash;

function protectedPath(file, config) {
  const folders = [".git", "node_modules", path.basename(String(config.sessionDir || "session")), path.basename(String(config.dataDir || "data"))];
  return file === ".env" || file.startsWith(".env.") || folders.some(folder => file === folder || file.startsWith(folder + "/"));
}

const safeTarget = file => {
  const target = path.resolve(root, file);
  return target.startsWith(root + path.sep) && !file.includes("\0") ? target : null;
};

// UPDATE.md → { version, groups: [{ icon, title, items }] }
function parseNotes(text) {
  const notes = { version: "", groups: [] };
  let group = null;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (/^#\s+/.test(line) && !notes.version) notes.version = line.replace(/^#\s+/, "").slice(0, 30);
    else if (/^##\s+/.test(line)) {
      const title = line.replace(/^##\s+/, "").slice(0, 30);
      group = { icon: /new|add|feature/i.test(title) ? "✨" : /fix|bug/i.test(title) ? "🛠️" : "📝", title, items: [] };
      notes.groups.push(group);
    } else if (/^[-*•]\s+/.test(line)) {
      if (!group) notes.groups.push(group = { icon: "📝", title: "Changes", items: [] });
      group.items.push(line.replace(/^[-*•]\s+/, "").slice(0, 90));
    }
  }
  notes.groups = notes.groups.filter(g => g.items.length);
  return notes;
}

async function fetchNotes(repo, branch, token) {
  try {
    const response = await fetch("https://raw.githubusercontent.com/" + repo + "/" + encodeURIComponent(branch) + "/" + NOTES_FILE,
      { headers: headers(token, "*/*"), signal: AbortSignal.timeout(20_000) });
    return response.ok ? parseNotes(await response.text()) : null;
  } catch { return null; }
}

const stateFile = config => path.resolve(String(config.dataDir || "data"), "update.json");
const savedVersion = config => { try { return JSON.parse(fs.readFileSync(stateFile(config), "utf8")).version || ""; } catch { return ""; } };
const saveVersion = (config, version) => {
  try {
    fs.mkdirSync(path.dirname(stateFile(config)), { recursive: true });
    fs.writeFileSync(stateFile(config), JSON.stringify({ version, at: new Date().toISOString() }));
  } catch { /* not important */ }
};

const noteLines = notes => (notes?.groups || []).flatMap(group => [
  "├ " + group.icon + " " + smallCaps(group.title),
  ...group.items.slice(0, 8).map(item => "│    • " + item)
]);

async function compare(config) {
  const { repo, branch, token } = settings();
  const tree = await github("https://api.github.com/repos/" + repo + "/git/trees/" + encodeURIComponent(branch) + "?recursive=1", token);
  const added = [];
  const changed = [];
  for (const item of tree.tree || []) {
    if (item.type !== "blob" || item.path === NOTES_FILE || protectedPath(item.path, config)) continue;
    const target = safeTarget(item.path);
    if (!target) continue;
    if (!fs.existsSync(target)) added.push(item);
    else if (!sameFile(fs.readFileSync(target), item.sha)) changed.push(item);
  }
  const notes = await fetchNotes(repo, branch, token);
  const commits = notes ? [] : await github("https://api.github.com/repos/" + repo + "/commits?sha=" + encodeURIComponent(branch) + "&per_page=5", token).catch(() => []);
  return { repo, branch, added, changed, notes, commits, truncated: Boolean(tree.truncated) };
}

function list(title, items) {
  if (!items.length) return [];
  return [
    "├ " + title + " (" + items.length + ")",
    ...items.slice(0, SHOW).map(item => "│    • " + item.path),
    ...(items.length > SHOW ? ["│    … +" + (items.length - SHOW) + " more"] : [])
  ];
}

// ─── .checkupdate ───────────────────────────────────────────────
function needsSetup(p) {
  return [
    "┌─⊷ 🔄 *" + smallCaps("update setup") + "*",
    "│",
    row(p + "setvar UPDATE_REPO=owner/name"),
    "│    ↳ your GitHub repository",
    row(p + "setvar UPDATE_BRANCH=main"),
    "│    ↳ only if the branch is not main",
    row(p + "setvar GITHUB_TOKEN=..."),
    "│    ↳ only for a private repository",
    "│",
    "└───────────⊷"
  ].join("\n");
}

async function checkupdate(ctx) {
  const p = ctx.config.prefix;
  if (!settings().repo) return ctx.reply(needsSetup(p));
  let result;
  try {
    result = await compare(ctx.config);
  } catch (error) {
    return ctx.reply("❌ " + String(error?.message || error).slice(0, 200));
  }
  const total = result.added.length + result.changed.length;
  const current = savedVersion(ctx.config);
  const latest = result.notes?.version || "";
  const lines = [
    "┌─⊷ 🔄 *" + smallCaps("update check") + "*",
    "│",
    "├ " + smallCaps("repo") + "    ⟶ " + result.repo + " (" + result.branch + ")",
    ...(latest ? ["├ " + smallCaps("version") + " ⟶ " + (current && current !== latest ? current + " → " : "") + latest] : []),
    "├ " + smallCaps("status") + "  ⟶ " + (total ? "🟡 " + total + " file" + (total > 1 ? "s" : "") + " to update" : "🟢 up to date"),
    "│",
    ...(total ? noteLines(result.notes) : []),
    ...(total && noteLines(result.notes).length ? ["│"] : []),
    ...list("✨ " + smallCaps("new files"), result.added),
    ...list("✏️ " + smallCaps("changed files"), result.changed)
  ];
  if (total && result.commits.length) {
    lines.push("│", "├ 🕒 " + smallCaps("latest changes"),
      ...result.commits.slice(0, 3).map(c => "│    • " + String(c.commit?.message || "").split("\n")[0].slice(0, 60)));
  }
  if (total) lines.push("│", "├ ⚠️ your own edits to these files are replaced (a backup is kept)");
  if (result.truncated) lines.push("├ ⚠️ the repository is very large: the list may be incomplete");
  lines.push("│", "└───────────⊷");
  const text = lines.filter((line, i) => !(line === "│" && lines[i - 1] === "│")).join("\n");
  if (!total) return ctx.reply(text);
  await sendInteractive(ctx.sock, ctx.jid, {
    text, footer: FOOTER, quoted: ctx.msg,
    buttons: [{ type: "reply", text: "⬇️ Update now", id: p + "update" }],
    fallbackText: text + "\n\nSend *" + p + "update*\n\n" + FOOTER
  });
}

// ─── .update ────────────────────────────────────────────────────
async function download(repo, branch, token, item) {
  const url = "https://raw.githubusercontent.com/" + repo + "/" + encodeURIComponent(branch) + "/" + item.path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(url, { headers: headers(token, "*/*"), signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(item.path + ": HTTP " + response.status);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!sameFile(buffer, item.sha)) throw new Error(item.path + ": the downloaded file is not the one on GitHub");
  return buffer;
}

function backupRoot(config) {
  return path.resolve(String(config.dataDir || "data"), "update-backup");
}

function pruneBackups(dir) {
  const old = fs.readdirSync(dir).sort().slice(0, -KEEP_BACKUPS);
  for (const name of old) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
}

const restartSoon = () => setTimeout(() => process.exit(0), 3000);

async function update(ctx) {
  const p = ctx.config.prefix;
  const { repo, branch, token } = settings();
  if (!repo) return ctx.reply(needsSetup(p));
  if (String(ctx.args || "").trim().toLowerCase() === "rollback") return rollback(ctx);

  let result;
  try {
    result = await compare(ctx.config);
  } catch (error) {
    return ctx.reply("❌ " + String(error?.message || error).slice(0, 200));
  }
  const files = [...result.added, ...result.changed];
  if (!files.length) return ctx.reply("🟢 " + smallCaps("already up to date"));

  await ctx.reply("⬇️ " + smallCaps("updating") + " " + files.length + " file" + (files.length > 1 ? "s" : "") + "…");

  // 1) download and verify everything first: nothing is written if one file fails
  const downloaded = [];
  try {
    for (let i = 0; i < files.length; i += 5) {
      const part = await Promise.all(files.slice(i, i + 5).map(async item => ({ item, buffer: await download(repo, branch, token, item) })));
      downloaded.push(...part);
    }
  } catch (error) {
    return ctx.reply("❌ " + smallCaps("update stopped") + " — nothing was changed\n> " + String(error?.message || error).slice(0, 200));
  }

  // 2) backup the old files, then write the new ones
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const folder = path.join(backupRoot(ctx.config), stamp);
  const manifest = { added: result.added.map(item => item.path), changed: result.changed.map(item => item.path) };
  try {
    for (const item of result.changed) {
      const from = safeTarget(item.path);
      const to = path.join(folder, "files", item.path);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "manifest.json"), JSON.stringify(manifest));
    for (const { item, buffer } of downloaded) {
      const target = safeTarget(item.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, buffer);
    }
    pruneBackups(backupRoot(ctx.config));
  } catch (error) {
    return ctx.reply("❌ " + smallCaps("could not write the files") + "\n> " + String(error?.message || error).slice(0, 200) + "\nTry *" + p + "update rollback*");
  }

  // 3) new packages
  let packages = "";
  if (files.some(item => item.path === "package.json")) {
    try {
      await execFileAsync(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--no-audit", "--no-fund"], { timeout: 8 * 60_000 });
      packages = "├ 📦 packages installed";
    } catch (error) {
      packages = "├ ⚠️ package.json changed but 'npm install' failed: run it yourself";
    }
  }

  if (result.notes?.version) saveVersion(ctx.config, result.notes.version);
  await ctx.reply([
    "┌─⊷ ✅ *" + smallCaps("updated") + "*" + (result.notes?.version ? "  " + result.notes.version : ""),
    "│",
    "├ ✨ " + result.added.length + " new   ✏️ " + result.changed.length + " changed",
    ...noteLines(result.notes),
    packages,
    "├ 🔁 " + smallCaps("restarting now") + "…",
    "│    ↳ if it does not come back, start the bot again",
    "├ ↩️ " + p + "update rollback  undoes this",
    "│",
    "└───────────⊷"
  ].filter(Boolean).join("\n"));
  restartSoon();
}

async function rollback(ctx) {
  const dir = backupRoot(ctx.config);
  const last = fs.existsSync(dir) ? fs.readdirSync(dir).sort().at(-1) : "";
  if (!last) return ctx.reply("No backup found.");
  const folder = path.join(dir, last);
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8"));
    for (const file of manifest.changed) {
      const target = safeTarget(file);
      if (target) fs.copyFileSync(path.join(folder, "files", file), target);
    }
    for (const file of manifest.added) {
      const target = safeTarget(file);
      if (target) fs.rmSync(target, { force: true });
    }
    fs.rmSync(folder, { recursive: true, force: true });
  } catch (error) {
    return ctx.reply("❌ " + String(error?.message || error).slice(0, 200));
  }
  await ctx.reply("↩️ " + smallCaps("rolled back") + " — restarting…");
  restartSoon();
}

const ownerOnly = run => async ctx => {
  if (!ctx.owner) return ctx.reply("⛔ " + smallCaps("this command is for the bot owner only"));
  if (busy) return ctx.reply("⏳ An update is already running.");
  busy = true;
  try { await run(ctx); } finally { busy = false; }
};

export default [
  { name: "checkupdate", aliases: ["checkupdates"], category: "Owner", description: "Show what changed in the GitHub repo.", run: ownerOnly(checkupdate) },
  { name: "update", category: "Owner", description: "Update the bot from the GitHub repo. .update rollback undoes it.", run: ownerOnly(update) }
];
