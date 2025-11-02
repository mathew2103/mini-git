const fs = require("fs");
const path = require("path");

function ensureBranching(minigitPath) {
  const branchesDir = path.join(minigitPath, "branches");
  if (!fs.existsSync(branchesDir)) fs.mkdirSync(branchesDir);
  const metaPath = path.join(minigitPath, "meta.json");
  if (!fs.existsSync(metaPath)) {
    const legacyLogPath = path.join(minigitPath, "commit_log.json");
    let legacyArray = [];
    if (fs.existsSync(legacyLogPath)) {
      try { legacyArray = JSON.parse(fs.readFileSync(legacyLogPath, "utf-8")); } catch (_) { legacyArray = []; }
    }
    const mainLogPath = path.join(branchesDir, "main.json");
    if (!fs.existsSync(mainLogPath)) {
      fs.writeFileSync(mainLogPath, JSON.stringify(legacyArray, null, 2));
    }
    const maxId = legacyArray.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
    const metaInit = {
      nextCommitId: (maxId || 0) + 1,
      branches: { current: "main", list: ["main"] },
    };
    fs.writeFileSync(metaPath, JSON.stringify(metaInit, null, 2));
  }
}

function listOrSwitch(name) {
  const minigitPath = path.join(process.cwd(), ".minigit");
  if (!fs.existsSync(minigitPath)) {
    console.error("Minigit not initialized. Run `mini-git init` first.");
    return;
  }

  ensureBranching(minigitPath);

  const metaPath = path.join(minigitPath, "meta.json");
  const branchesDir = path.join(minigitPath, "branches");
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
  const list = new Set(meta.branches?.list || []);
  const current = meta.branches?.current || "main";

  if (!name) {
    console.log(`Current branch: ${current}`);
    console.log(`Branches: ${Array.from(list).sort().join(", ")}`);
    return;
  }

  if (name === current) {
    console.log(`Already on branch '${name}'.`);
    return;
  }

  const targetLogPath = path.join(branchesDir, `${name}.json`);
  if (list.has(name) && fs.existsSync(targetLogPath)) {
    // switch only
    meta.branches.current = name;
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
    // Apply branch snapshot to working directory for tracked files
    try {
      applySnapshot(minigitPath, name);
      console.log(`🔁 Switched to branch '${name}' and updated working files.`);
    } catch (e) {
      console.warn(`Switched to '${name}', but failed to apply snapshot: ${e.message}`);
    }
    return;
  }

  // create new branch from current and switch
  const currentLogPath = path.join(branchesDir, `${current}.json`);
  let baseLog = [];
  if (fs.existsSync(currentLogPath)) {
    try { baseLog = JSON.parse(fs.readFileSync(currentLogPath, "utf-8")); } catch { baseLog = []; }
  }
  fs.writeFileSync(targetLogPath, JSON.stringify(baseLog, null, 2));
  list.add(name);
  meta.branches.list = Array.from(list);
  meta.branches.current = name;
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
  try {
    applySnapshot(minigitPath, name);
    console.log(`🌿 Created and switched to branch '${name}' from '${current}', updated working files.`);
  } catch (e) {
    console.warn(`Created and switched to '${name}', but failed to apply snapshot: ${e.message}`);
  }
}

module.exports = listOrSwitch;

// ----- Helpers to apply a branch snapshot to working directory -----
function applySnapshot(minigitPath, branchName) {
  const branchesDir = path.join(minigitPath, "branches");
  const objectsDir = path.join(minigitPath, "objects");
  const trackedPath = path.join(minigitPath, "tracked.json");

  const branchLogPath = path.join(branchesDir, `${branchName}.json`);
  if (!fs.existsSync(branchLogPath)) return; // nothing to do

  let logArr = [];
  try { logArr = JSON.parse(fs.readFileSync(branchLogPath, "utf-8")); } catch { logArr = []; }
  if (!Array.isArray(logArr) || logArr.length === 0) return; // no commits -> nothing to apply

  // HEAD is first entry (newest on top)
  const headEntry = logArr[0];
  const snapshot = headEntry.files || {};

  // Load tracked files list; only modify tracked files to avoid clobbering untracked content
  let tracked = [];
  if (fs.existsSync(trackedPath)) {
    try { tracked = JSON.parse(fs.readFileSync(trackedPath, "utf-8")); } catch { tracked = []; }
  }

  const trackedSet = new Set(tracked);
  const snapshotSet = new Set(Object.keys(snapshot));

  // 1) Write/overwrite files that exist in snapshot
  let written = 0;
  for (const rel of snapshotSet) {
    if (trackedSet.size > 0 && !trackedSet.has(rel)) continue; // respect tracking
    const abs = path.resolve(rel);
    // Ensure target dir exists
    const dir = path.dirname(abs);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const hash = snapshot[rel];
    const objPath = path.join(objectsDir, hash);
    const content = fs.existsSync(objPath) ? fs.readFileSync(objPath, "utf-8") : "";
    fs.writeFileSync(abs, content, "utf-8");
    written++;
  }

  // 2) Remove tracked files that are not present in snapshot
  let removed = 0;
  for (const rel of trackedSet) {
    if (snapshotSet.has(rel)) continue;
    const abs = path.resolve(rel);
    if (fs.existsSync(abs)) {
      try {
        const st = fs.statSync(abs);
        if (st.isFile()) {
          fs.unlinkSync(abs);
          removed++;
        }
      } catch (_) {
        // ignore
      }
    }
  }

  // Optional: report counts
  if (written || removed) {
    console.log(`   Applied snapshot: ${written} file(s) written, ${removed} removed.`);
  } else {
    console.log(`   Nothing to update for tracked files.`);
  }
}

/**
 * mini-git branch
 * tell me the currnet branch
 * 
 * mini-git branch main
 * switch to main branch
 */