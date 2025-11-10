const fs = require("fs");
const path = require("path");

// ----- Helper to load content from hash -----
function loadObject(minigitPath, hash) {
  const objectPath = path.join(minigitPath, "objects", hash);
  if (fs.existsSync(objectPath)) {
    return fs.readFileSync(objectPath, "utf-8");
  }
  return null;
}

// ----- Main revert function -----
function revert(commitId) {
  const minigitPath = path.join(process.cwd(), ".minigit");
  
  if (!fs.existsSync(minigitPath)) {
    console.error("Minigit not initialized. Run `mini-git init` first.");
    return;
  }

  const metaPath = path.join(minigitPath, "meta.json");
  if (!fs.existsSync(metaPath)) {
    console.error("Repository metadata not found. Run `mini-git init` first.");
    return;
  }

  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
  } catch (err) {
    console.error("Failed to read meta.json:", err.message);
    return;
  }

  const branch = meta?.branches?.current;
  if (!branch) {
    console.error("Current branch not set in meta.json.");
    return;
  }

  const commitLogPath = path.join(minigitPath, "branches", `${branch}.json`);
  if (!fs.existsSync(commitLogPath)) {
    console.error(`No commits found for branch '${branch}'.`);
    return;
  }

  // Parse commit ID
  const targetCommitId = parseInt(commitId);
  if (isNaN(targetCommitId)) {
    console.error("Invalid commit ID. Please provide a numeric commit ID.");
    return;
  }

  // Load commit history
  const commitLogArray = JSON.parse(fs.readFileSync(commitLogPath, "utf-8"));
  
  // Find the target commit
  const targetCommit = commitLogArray.find(c => c.id === targetCommitId);
  
  if (!targetCommit) {
    console.error(`Commit ${targetCommitId} not found.`);
    console.log(`Available commits: ${commitLogArray.map(c => c.id).join(", ")}`);
    return;
  }

  console.log(`\n🔄 Reverting to Commit ${targetCommitId}: "${targetCommit.message}"`);
  console.log(`   Timestamp: ${targetCommit.timestamp}\n`);

  // Restore files from the commit
  const filesRestored = [];
  const filesFailed = [];

  for (const [filePath, hash] of Object.entries(targetCommit.files)) {
    try {
      // Load content from object store
      const content = loadObject(minigitPath, hash);
      
      if (content === null) {
        console.error(`   ✗ ${filePath} - Object ${hash.substring(0, 8)}... not found`);
        filesFailed.push(filePath);
        continue;
      }

      // Write content back to file
      const absPath = path.resolve(filePath);
      const dir = path.dirname(absPath);
      
      // Create directory if it doesn't exist
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      
      fs.writeFileSync(absPath, content, "utf-8");
      console.log(`   ✓ ${filePath}`);
      filesRestored.push(filePath);
    } catch (error) {
      console.error(`   ✗ ${filePath} - Error: ${error.message}`);
      filesFailed.push(filePath);
    }
  }

  // Summary
  console.log(`\n📊 Summary:`);
  console.log(`   Restored: ${filesRestored.length} file(s)`);
  if (filesFailed.length > 0) {
    console.log(`   Failed: ${filesFailed.length} file(s)`);
  }
  console.log(`\n✅ Revert complete!`);
  console.log(`💡 Tip: Run 'mini-git commit "Reverted to commit ${targetCommitId}"' to save this state.`);
}

module.exports = revert;
