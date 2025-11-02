const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// ----- Helper to hash file content -----
function hashContent(content) {
  return crypto.createHash("sha256").update(content, "utf-8").digest("hex");
}

// ----- Helper to save content as object -----
function saveObject(minigitPath, content) {
  const hash = hashContent(content);
  const objectsDir = path.join(minigitPath, "objects");
  
  // Create objects directory if it doesn't exist
  if (!fs.existsSync(objectsDir)) {
    fs.mkdirSync(objectsDir, { recursive: true });
  }
  
  // Save content to objects/<hash>
  const objectPath = path.join(objectsDir, hash);
  if (!fs.existsSync(objectPath)) {
    fs.writeFileSync(objectPath, content, "utf-8");
  }
  
  return hash;
}

// ----- Helper to load content from hash -----
function loadObject(minigitPath, hash) {
  const objectPath = path.join(minigitPath, "objects", hash);
  if (fs.existsSync(objectPath)) {
    return fs.readFileSync(objectPath, "utf-8");
  }
  return null;
}

// ----- Singly Linked List Node -----
class CommitNode {
  constructor(id, message, timestamp, snapshot) {
    this.id = id;
    this.message = message;
    this.timestamp = timestamp;
    this.snapshot = snapshot;
    this.next = null; // Points to previous commit
  }
}

// ----- Helper to load commit history -----
function loadCommitHistory(commitLogPath) {
  if (!fs.existsSync(commitLogPath)) return null;

  const commitLogArray = JSON.parse(fs.readFileSync(commitLogPath, "utf-8"));
  let head = null;

  // Reconstruct linked list BACKWARDS (latest -> oldest)
  // Iterate through array in reverse order to build the chain
  for (let i = commitLogArray.length - 1; i >= 0; i--) {
    const c = commitLogArray[i];
    const node = new CommitNode(c.id, c.message, c.timestamp, c.files || {});
    node.next = head; // Point to previous (older) commit
    head = node; // This node becomes the new head
  }

  return head; // HEAD points to latest commit node
}

// ----- Helper to get next commit ID -----
function getNextCommitId(head) {
  return head ? head.id + 1 : 1;
}

// ----- Main commit function -----
function commit(message) {
  const minigitPath = path.join(process.cwd(), ".minigit");
  if (!fs.existsSync(minigitPath)) {
    console.error("Minigit not initialized. Run `mini-git init` first.");
    return;
  }

  const trackedPath = path.join(minigitPath, "tracked.json");
  if (!fs.existsSync(trackedPath)) {
    console.error("No tracked files found. Use `mini-git add <file>` first.");
    return;
  }

  const trackedFiles = new Set(JSON.parse(fs.readFileSync(trackedPath, "utf-8")));
  if (trackedFiles.size === 0) {
    console.error("Tracked file list is empty. Nothing to commit.");
    return;
  }

  // Ensure branching meta exists or migrate from legacy layout
  const branchesDir = path.join(minigitPath, "branches");
  if (!fs.existsSync(branchesDir)) fs.mkdirSync(branchesDir, { recursive: true });
  const metaPath = path.join(minigitPath, "meta.json");

  // Migrate legacy single log to branches/main if meta is missing
  if (!fs.existsSync(metaPath)) {
    const legacyLogPath = path.join(minigitPath, "commit_log.json");
    let legacyArray = [];
    if (fs.existsSync(legacyLogPath)) {
      try { legacyArray = JSON.parse(fs.readFileSync(legacyLogPath, "utf-8")); } catch (_) { legacyArray = []; }
    }
    const maxId = legacyArray.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
    const metaInit = {
      nextCommitId: (maxId || 0) + 1,
      branches: { current: "main", list: ["main"] },
    };
    fs.writeFileSync(metaPath, JSON.stringify(metaInit, null, 2));
    const mainLogPath = path.join(branchesDir, "main.json");
    if (!fs.existsSync(mainLogPath)) {
      fs.writeFileSync(mainLogPath, JSON.stringify(legacyArray, null, 2));
    }
  }

  // Load current branch
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
  const currentBranch = meta.branches?.current || "main";
  const branchLogPath = path.join(branchesDir, `${currentBranch}.json`);
  if (!fs.existsSync(branchLogPath)) {
    fs.writeFileSync(branchLogPath, JSON.stringify([], null, 2));
    // ensure branch is listed
    if (!meta.branches.list.includes(currentBranch)) {
      meta.branches.list.push(currentBranch);
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
    }
  }

  // Load current HEAD for this branch to check for changes
  const HEAD = loadCommitHistory(branchLogPath);

  // Get previous commit's snapshot (if exists)
  const previousSnapshot = HEAD ? HEAD.snapshot : {};

  // Build complete snapshot with hashes and detect changes
  const snapshot = {};
  const changedFiles = [];
  const unchangedFiles = [];

  trackedFiles.forEach((filePath) => {
    const absPath = path.resolve(filePath);
    if (fs.existsSync(absPath)) {
      const currentContent = fs.readFileSync(absPath, "utf-8");
      const currentHash = saveObject(minigitPath, currentContent);
      const previousHash = previousSnapshot[filePath];

      // Always add hash to snapshot (we store hashes, not content)
      snapshot[filePath] = currentHash;

      // Track which files changed for reporting (compare hashes)
      if (currentHash !== previousHash) {
        changedFiles.push(filePath);
      } else {
        unchangedFiles.push(filePath);
      }
    } else {
      console.warn(`Warning: Tracked file missing: ${filePath}`);
    }
  });

// ----- Consolidated DAG graph helpers -----
function writeCommitToGraph(minigitPath, commitObj) {
  const graphRoot = path.join(minigitPath, "graph");
  if (!fs.existsSync(graphRoot)) fs.mkdirSync(graphRoot, { recursive: true });
  const graphFile = path.join(graphRoot, "commits.json");
  const perDir = path.join(graphRoot, "commits");

  // Migrate existing per-commit files into commits.json once
  if (!fs.existsSync(graphFile) && fs.existsSync(perDir)) {
    try {
      const files = fs.readdirSync(perDir).filter((f) => f.toLowerCase().endsWith('.json'));
      const migrated = [];
      for (const f of files) {
        try {
          const obj = JSON.parse(fs.readFileSync(path.join(perDir, f), 'utf-8'));
          if (obj && typeof obj.id !== 'undefined') migrated.push(obj);
        } catch (_) { /* ignore bad json */ }
      }
      migrated.sort((a, b) => (a.id || 0) - (b.id || 0));
      fs.writeFileSync(graphFile, JSON.stringify(migrated, null, 2));
    } catch (_) {
      // fall through to create empty graph file
    }
  }

  let arr = [];
  if (fs.existsSync(graphFile)) {
    try { arr = JSON.parse(fs.readFileSync(graphFile, 'utf-8')) || []; } catch { arr = []; }
  }
  // replace if id exists, else append
  const idx = arr.findIndex((e) => e && e.id === commitObj.id);
  if (idx >= 0) arr[idx] = commitObj; else arr.push(commitObj);
  arr.sort((a, b) => (a.id || 0) - (b.id || 0));
  fs.writeFileSync(graphFile, JSON.stringify(arr, null, 2));
}

  // Check if there are any changes to commit
  if (changedFiles.length === 0) {
    console.log("📝 No changes detected. Nothing to commit.");
    console.log(`Tracked files: ${trackedFiles.size}, Unchanged: ${unchangedFiles.length}`);
    return;
  }

  // Show what's being committed
  console.log(`\n📦 Changes detected in ${changedFiles.length} file(s):`);
  changedFiles.forEach((file) => console.log(`   - ${file}`));
  if (unchangedFiles.length > 0) {
    console.log(`\n✓ Skipped ${unchangedFiles.length} unchanged file(s)`);
  }

  // Create new commit node with complete snapshot
  const commitId = getNextCommitId(HEAD);
  const timestamp = new Date().toISOString();
  const newNode = new CommitNode(commitId, message || `Commit ${commitId}`, timestamp, snapshot);
  newNode.next = HEAD || null;

  // Serialize linked list to array (INCLUDING snapshot files)
  // Traverse from latest (newNode) to oldest, and push to array
  let commitLogArray = [];
  let node = newNode;
  while (node) {
    commitLogArray.push({
      id: node.id,
      timestamp: node.timestamp,
      message: node.message,
      files: node.snapshot || {},
    });
    node = node.next;
  }

  // Write branch-specific log
  fs.writeFileSync(branchLogPath, JSON.stringify(commitLogArray, null, 2));

  // Bump global nextCommitId
  const nextId = meta.nextCommitId || (commitId + 1);
  meta.nextCommitId = Math.max(nextId, commitId + 1);
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));

  // Write DAG commit object with parent(s) into consolidated graph file
  {
    const parents = [];
    if (newNode.next && typeof newNode.next.id !== 'undefined') {
      parents.push(newNode.next.id);
    }
    const commitObject = { id: commitId, parents, timestamp, message: newNode.message };
    writeCommitToGraph(minigitPath, commitObject);
  }

  console.log(`✅ Commit ${commitId} saved: "${newNode.message}"`);
}

module.exports = commit;
