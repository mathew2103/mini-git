const fs = require("fs");
const path = require("path");

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf-8")); } catch { return fallback; }
}

function loadBranchLog(minigitPath, branch) {
  const file = path.join(minigitPath, "branches", `${branch}.json`);
  if (!fs.existsSync(file)) return [];
  return readJSON(file, []);
}

function headOf(logArr) {
  if (!Array.isArray(logArr) || logArr.length === 0) return null;
  return logArr[0]?.id || logArr[logArr.length - 1]?.id || null;
}

function findBaseCommitId(currentLog, sourceLog) {
  // Find the last common commit id scanning from the end (oldest->newest)
  const set = new Set(sourceLog.map(e => e.id));
  for (let i = currentLog.length - 1; i >= 0; i--) {
    if (set.has(currentLog[i].id)) return currentLog[i].id;
  }
  return null;
}

function snapshotForCommitId(logArr, commitId) {
  if (!commitId) return {};
  for (let i = 0; i < logArr.length; i++) {
    if (logArr[i].id === commitId) {
      return logArr[i].files || {};
    }
  }
  return {};
}

function mergeSnapshots(minigitPath, base, ours, theirs) {
  const objectsDir = path.join(minigitPath, "objects");
  const allFiles = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]);
  const result = {};
  const conflicts = [];

  function readObj(hash) {
    if (!hash) return "";
    const p = path.join(objectsDir, hash);
    return fs.existsSync(p) ? fs.readFileSync(p, "utf-8") : "";
  }
  function writeObj(content) {
    const crypto = require("crypto");
    const hash = crypto.createHash("sha256").update(content, "utf-8").digest("hex");
    const p = path.join(objectsDir, hash);
    if (!fs.existsSync(p)) fs.writeFileSync(p, content, "utf-8");
    return hash;
  }

  for (const file of allFiles) {
    const hb = base[file];
    const ho = ours[file];
    const ht = theirs[file];

    if (ho === ht) {
      // identical in ours and theirs (including undefined) -> keep one of them
      if (typeof ho !== 'undefined') result[file] = ho;
      continue;
    }

    if (ho === hb && ht !== hb) {
      // only theirs changed
      if (typeof ht !== 'undefined') result[file] = ht;
      continue;
    }
    if (ht === hb && ho !== hb) {
      // only ours changed
      if (typeof ho !== 'undefined') result[file] = ho;
      continue;
    }

    // both changed differently -> conflict, synthesize content with markers
    const oursText = readObj(ho);
    const theirsText = readObj(ht);
    const merged = [
      '<<<<<<< OURS',
      oursText,
      '=======',
      theirsText,
      '>>>>>>> THEIRS',
      ''
    ].join("\n");
    const mergedHash = writeObj(merged);
    result[file] = mergedHash;
    conflicts.push(file);
  }

  return { snapshot: result, conflicts };
}

function merge(sourceBranch) {
  if (!sourceBranch) {
    console.error("Usage: mini-git merge <source-branch>");
    return;
  }

  const minigitPath = path.join(process.cwd(), ".minigit");
  if (!fs.existsSync(minigitPath)) {
    console.error("Minigit not initialized. Run `mini-git init` first.");
    return;
  }

  const metaPath = path.join(minigitPath, "meta.json");
  const branchesDir = path.join(minigitPath, "branches");
  if (!fs.existsSync(metaPath) || !fs.existsSync(branchesDir)) {
    console.error("Branching not initialized. Run `mini-git init` first.");
    return;
  }

  const meta = readJSON(metaPath, null);
  const currentBranch = meta?.branches?.current || "main";
  if (currentBranch === sourceBranch) {
    console.error("Cannot merge a branch into itself.");
    return;
  }

  const currentLog = loadBranchLog(minigitPath, currentBranch);
  const sourceLog = loadBranchLog(minigitPath, sourceBranch);
  if (sourceLog.length === 0) {
    console.error(`Source branch '${sourceBranch}' has no history.`);
    return;
  }

  const currentHead = headOf(currentLog);
  const sourceHead = headOf(sourceLog);
  const baseId = findBaseCommitId(currentLog, sourceLog);

  const baseSnap = snapshotForCommitId(currentLog, baseId) || {};
  const oursSnap = snapshotForCommitId(currentLog, currentHead) || {};
  const theirsSnap = snapshotForCommitId(sourceLog, sourceHead) || {};

  const { snapshot: mergedSnap, conflicts } = mergeSnapshots(minigitPath, baseSnap, oursSnap, theirsSnap);

  // Allocate new commit id
  const commitId = meta.nextCommitId || 1;
  const timestamp = new Date().toISOString();
  const message = conflicts.length > 0
    ? `Merge branch '${sourceBranch}' into '${currentBranch}' (with ${conflicts.length} conflict(s))`
    : `Merge branch '${sourceBranch}' into '${currentBranch}'`;

  // Update current branch log: prepend new commit with full snapshot
  const newEntry = { id: commitId, timestamp, message, files: mergedSnap };
  const newLog = [newEntry, ...currentLog];
  fs.writeFileSync(path.join(branchesDir, `${currentBranch}.json`), JSON.stringify(newLog, null, 2));

  // Update meta nextCommitId
  meta.nextCommitId = commitId + 1;
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));

  // Persist DAG commit object with two parents into consolidated graph file
  const commitObject = {
    id: commitId,
    parents: [currentHead, sourceHead].filter(v => typeof v !== 'undefined' && v !== null),
    timestamp,
    message,
  };
  writeCommitToGraph(minigitPath, commitObject);

  // Report
  console.log(`🔀 Merge complete. Created commit ${commitId} on '${currentBranch}'.`);
  if (conflicts.length > 0) {
    console.log(`⚠ Conflicts in ${conflicts.length} file(s):`);
    conflicts.forEach(f => console.log(` - ${f}`));
    console.log("Conflict markers were written into merged blobs. Resolve by editing files and committing.");
  }
}

module.exports = merge;

// Reuse consolidated graph writer (duplicated minimal helper to avoid import cycles)
function writeCommitToGraph(minigitPath, commitObj) {
  const fs = require('fs');
  const path = require('path');
  const graphRoot = path.join(minigitPath, "graph");
  if (!fs.existsSync(graphRoot)) fs.mkdirSync(graphRoot, { recursive: true });
  const graphFile = path.join(graphRoot, "commits.json");
  const perDir = path.join(graphRoot, "commits");

  if (!fs.existsSync(graphFile) && fs.existsSync(perDir)) {
    try {
      const files = fs.readdirSync(perDir).filter((f) => f.toLowerCase().endsWith('.json'));
      const migrated = [];
      for (const f of files) {
        try {
          const obj = JSON.parse(fs.readFileSync(path.join(perDir, f), 'utf-8'));
          if (obj && typeof obj.id !== 'undefined') migrated.push(obj);
        } catch (_) {}
      }
      migrated.sort((a, b) => (a.id || 0) - (b.id || 0));
      fs.writeFileSync(graphFile, JSON.stringify(migrated, null, 2));
    } catch (_) {}
  }

  let arr = [];
  if (fs.existsSync(graphFile)) {
    try { arr = JSON.parse(fs.readFileSync(graphFile, 'utf-8')) || []; } catch { arr = []; }
  }
  const idx = arr.findIndex((e) => e && e.id === commitObj.id);
  if (idx >= 0) arr[idx] = commitObj; else arr.push(commitObj);
  arr.sort((a, b) => (a.id || 0) - (b.id || 0));
  fs.writeFileSync(graphFile, JSON.stringify(arr, null, 2));
}
