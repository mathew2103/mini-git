const fs = require("fs");
const path = require("path");

// ----- Singly Linked List Node -----
class CommitNode {
  constructor(id, message, timestamp, snapshot) {
    this.id = id;
    this.message = message;
    this.timestamp = timestamp;
    this.snapshot = snapshot; // Map of filePath -> content
    this.next = null;         // Points to previous commit
  }
}

// ----- Helper to load commit history -----
function loadCommitHistory(commitLogPath) {
  if (!fs.existsSync(commitLogPath)) return null;

  const commitLogArray = JSON.parse(fs.readFileSync(commitLogPath, "utf-8"));
  let head = null;
  let prevNode = null;

  // Reconstruct linked list from JSON array (latest commit last)
  for (const c of commitLogArray) {
    const snapshotPath = path.join(".minigit", "commits", `${c.id}.json`);
    if (!fs.existsSync(snapshotPath)) continue;

    const snapshotData = JSON.parse(fs.readFileSync(snapshotPath, "utf-8"));
    const node = new CommitNode(c.id, c.message, c.timestamp, snapshotData.files);

    if (prevNode) prevNode.next = node;
    else head = node; // first node (oldest)
    prevNode = node;
  }

  return prevNode; // HEAD points to latest commit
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

  // Load tracked files into a Set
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

  // Build snapshot (Map) of filePath -> content
  const snapshot = {};
  trackedFiles.forEach((filePath) => {
    const absPath = path.resolve(filePath);
    if (fs.existsSync(absPath)) {
      snapshot[filePath] = fs.readFileSync(absPath, "utf-8");
    } else {
      console.warn(`Warning: Tracked file missing: ${filePath}`);
    }
  });

  // Ensure commits folder exists
  const commitsDir = path.join(minigitPath, "commits");
  if (!fs.existsSync(commitsDir)) fs.mkdirSync(commitsDir);

  // Load current HEAD from commit_log.json (linked list)
  const commitLogPath = path.join(minigitPath, "commit_log.json");
  const HEAD = loadCommitHistory(commitLogPath);

  // Create new commit node
  const commitId = getNextCommitId(HEAD);
  const timestamp = new Date().toISOString();
  const newNode = new CommitNode(commitId, message || `Commit ${commitId}`, timestamp, snapshot);

  // Link new node to previous HEAD
  newNode.next = HEAD || null;

  // Save commit snapshot
  const commitFile = path.join(commitsDir, `${commitId}.json`);
  fs.writeFileSync(commitFile, JSON.stringify({ files: snapshot }, null, 2));

  // Update commit_log.json (serialize linked list to array)
  let commitLogArray = [];
  let node = newNode;
  while (node) {
    commitLogArray.unshift({
      id: node.id,
      timestamp: node.timestamp,
      message: node.message,
    });
    node = node.next;
  }
  fs.writeFileSync(commitLogPath, JSON.stringify(commitLogArray, null, 2));

  console.log(`✅ Commit ${commitId} saved: "${newNode.message}"`);
}

module.exports = commit;
