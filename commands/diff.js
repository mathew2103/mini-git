const fs = require("fs");
const path = require("path");

// Enhanced LCS-based diff algorithm (Longest Common Subsequence)
function computeLCSDiff(oldContent, newContent) {
  const oldLines = oldContent.split("\n");
  const newLines = newContent.split("\n");
  
  // Build LCS table using dynamic programming
  const m = oldLines.length;
  const n = newLines.length;
  const lcs = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
  
  // Fill LCS table
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldLines[i - 1] === newLines[j - 1]) {
        lcs[i][j] = lcs[i - 1][j - 1] + 1;
      } else {
        lcs[i][j] = Math.max(lcs[i - 1][j], lcs[i][j - 1]);
      }
    }
  }
  
  // Backtrack to build diff
  const diff = [];
  let i = m, j = n;
  
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldLines[i - 1] === newLines[j - 1]) {
      // Lines are the same
      diff.unshift({ 
        type: "same", 
        line: oldLines[i - 1], 
        oldLineNum: i,
        newLineNum: j
      });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || lcs[i][j - 1] >= lcs[i - 1][j])) {
      // Line added
      diff.unshift({ 
        type: "add", 
        line: newLines[j - 1], 
        newLineNum: j
      });
      j--;
    } else if (i > 0) {
      // Line removed
      diff.unshift({ 
        type: "remove", 
        line: oldLines[i - 1], 
        oldLineNum: i
      });
      i--;
    }
  }
  
  return diff;
}

// Format diff output with context
function formatDiff(diff, filepath, showContext = 3) {
  const output = [];
  output.push(`\n${"=".repeat(60)}`);
  output.push(`File: ${filepath}`);
  output.push("=".repeat(60));
  
  let hasChanges = false;
  let contextBuffer = [];
  let changeBlock = [];
  let inChangeBlock = false;
  
  for (let i = 0; i < diff.length; i++) {
    const item = diff[i];
    
    if (item.type === "same") {
      if (inChangeBlock) {
        // We were in a change block, check if we should close it
        contextBuffer.push(item);
        
        if (contextBuffer.length > showContext) {
          // End of change block - output it
          const contextToShow = contextBuffer.slice(0, showContext);
          changeBlock.push(...contextToShow);
          output.push(...changeBlock.map(formatLine));
          
          changeBlock = [];
          contextBuffer = [];
          inChangeBlock = false;
          hasChanges = true;
        }
      } else {
        // Keep track of potential leading context
        contextBuffer.push(item);
        if (contextBuffer.length > showContext) {
          contextBuffer.shift();
        }
      }
    } else {
      // This is a change (add or remove)
      if (!inChangeBlock) {
        // Start new change block with leading context
        changeBlock = [...contextBuffer];
        contextBuffer = [];
        inChangeBlock = true;
      }
      changeBlock.push(item);
    }
  }
  
  // Handle any remaining change block
  if (inChangeBlock && changeBlock.length > 0) {
    const contextToShow = contextBuffer.slice(0, showContext);
    changeBlock.push(...contextToShow);
    output.push(...changeBlock.map(formatLine));
    hasChanges = true;
  }
  
  if (!hasChanges) {
    output.push("(No changes)");
  }
  
  output.push("");
  return output.join("\n");
}

function formatLine(item) {
  if (item.type === "remove") {
    return `- ${String(item.oldLineNum).padStart(4)} | ${item.line}`;
  } else if (item.type === "add") {
    return `+ ${String(item.newLineNum).padStart(4)} | ${item.line}`;
  } else {
    return `  ${String(item.oldLineNum).padStart(4)} | ${item.line}`;
  }
}

// Get file content from hash (for your hash-based storage)
function getFileContent(minigitPath, hash) {
  if (!hash) return "";
  
  // Try different possible paths
  const possiblePaths = [
    path.join(minigitPath, "objects", hash),
    path.join(minigitPath, "objects", hash.substring(0, 2), hash.substring(2)),
    path.join(minigitPath, "commits", `${hash}.json`)
  ];
  
  for (const filePath of possiblePaths) {
    if (fs.existsSync(filePath)) {
      try {
        return fs.readFileSync(filePath, "utf-8");
      } catch (err) {
        continue;
      }
    }
  }
  
  return "";
}

// Get commit data (works with your hash-based storage)
function getCommitData(minigitPath, commitId) {
  // Aggregate commits from commit_log.json and any branch-specific logs
  const commits = [];
  const commitLogPath = path.join(minigitPath, "commit_log.json");
  if (fs.existsSync(commitLogPath)) {
    try {
      const base = JSON.parse(fs.readFileSync(commitLogPath, "utf-8"));
      if (Array.isArray(base)) commits.push(...base);
    } catch (err) {
      // ignore parse errors
    }
  }

  const branchesDir = path.join(minigitPath, "branches");
  if (fs.existsSync(branchesDir)) {
    const files = fs.readdirSync(branchesDir);
    for (const f of files) {
      if (f.endsWith('.json')) {
        try {
          const branchCommits = JSON.parse(fs.readFileSync(path.join(branchesDir, f), 'utf-8'));
          if (Array.isArray(branchCommits)) commits.push(...branchCommits);
        } catch (err) {
          // ignore
        }
      }
    }
  }

  const commit = commits.find(c => c.id === parseInt(commitId));

  if (!commit) {
    return null;
  }
  
  // Convert hash-based storage to content
  const filesWithContent = {};
  
  for (const [filepath, hash] of Object.entries(commit.files)) {
    const content = getFileContent(minigitPath, hash);
    filesWithContent[filepath] = content;
  }
  
  return {
    id: commit.id,
    message: commit.message,
    timestamp: commit.timestamp,
    files: filesWithContent
  };
}

function diff(commitId1, commitId2, options = {}) {
  const minigitPath = path.join(process.cwd(), ".minigit");
  
  if (!fs.existsSync(minigitPath)) {
    console.error("Minigit not initialized. Run 'mini-git init' first.");
    return;
  }

  const useUnified = options.unified || false;
  
  // Case 1: No arguments - compare working directory with last commit
  if (!commitId1) {
    // Aggregate commits from commit_log.json and branch logs, prefer branch logs
    // so branch-specific commits (e.g. commits stored in .minigit/branches/<name>.json)
    // are considered when selecting the latest commit.
    const allCommits = [];
    const commitLogPath = path.join(minigitPath, "commit_log.json");
    if (fs.existsSync(commitLogPath)) {
      try {
        const base = JSON.parse(fs.readFileSync(commitLogPath, 'utf-8'));
        if (Array.isArray(base)) allCommits.push(...base);
      } catch (err) {}
    }

    const branchesDir = path.join(minigitPath, 'branches');
    if (fs.existsSync(branchesDir)) {
      try {
        for (const f of fs.readdirSync(branchesDir)) {
          if (f.endsWith('.json')) {
            const branchFile = path.join(branchesDir, f);
            const branchCommits = JSON.parse(fs.readFileSync(branchFile, 'utf-8'));
            if (Array.isArray(branchCommits)) allCommits.push(...branchCommits);
          }
        }
      } catch (err) {}
    }

    if (allCommits.length === 0) {
      console.error('No commits to compare against.');
      return;
    }

    // Find the commit with the highest numeric ID
    const lastCommit = allCommits.reduce((a, b) => (Number(a.id) > Number(b.id) ? a : b));
    commitId1 = lastCommit.id;
    
    console.log(`\nComparing: Working Directory ↔ Commit ${commitId1} (Latest)`);
    console.log(`Latest Commit: "${lastCommit.message}"`);
    
    const commit1Data = getCommitData(minigitPath, commitId1);
    
    if (!commit1Data) {
      console.error(`Could not load commit ${commitId1}.`);
      return;
    }
    
    const trackedPath = path.join(minigitPath, "tracked.json");
    
    if (!fs.existsSync(trackedPath)) {
      console.log("No tracked files.");
      return;
    }
    
    const trackedFiles = JSON.parse(fs.readFileSync(trackedPath, "utf-8"));
    
    console.log(`\nComparing: Working Directory ↔ Commit ${commitId1}`);
    console.log(`Commit: "${lastCommit.message}"`);
    
    let changesFound = false;
    
    for (const file of trackedFiles) {
      // If the file wasn't present in the commit, skip it here; it will be
      // handled in the "new files" section below to avoid duplicate output.
      if (!Object.prototype.hasOwnProperty.call(commit1Data.files, file)) {
        continue;
      }

      const absPath = path.resolve(file);

      if (!fs.existsSync(absPath)) {
        console.log(formatDiff([{
          type: "remove",
          line: "(File deleted from working directory)",
          oldLineNum: 1
        }], file));
        changesFound = true;
        continue;
      }

      const currentContent = fs.readFileSync(absPath, "utf-8");
      const oldContent = commit1Data.files[file] || "";

      if (currentContent !== oldContent) {
        const diffResult = computeLCSDiff(oldContent, currentContent);
        console.log(formatDiff(diffResult, file));
        changesFound = true;
      }
    }
    
    // Check for new files
    for (const file of trackedFiles) {
      if (!commit1Data.files[file]) {
        const absPath = path.resolve(file);
        if (fs.existsSync(absPath)) {
          console.log(`\n${"=".repeat(60)}`);
          console.log(`File: ${file} (NEW FILE)`);
          console.log("=".repeat(60));
          const content = fs.readFileSync(absPath, "utf-8");
          const lines = content.split("\n");
          lines.forEach((line, idx) => {
            console.log(`+ ${String(idx + 1).padStart(4)} | ${line}`);
          });
          console.log();
          changesFound = true;
        }
      }
    }
    
    if (!changesFound) {
      console.log("\nNo changes detected. Working directory is clean.\n");
    }
    
    return;
  }
  
  // If a single commit ID is provided, compare that commit with the working directory
  if (commitId1 && !commitId2) {
    const commitData = getCommitData(minigitPath, commitId1);
    if (!commitData) {
      console.error(`Commit ${commitId1} not found.`);
      return;
    }

    console.log(`\nComparing: Commit ${commitId1} ↔ Working Directory`);
    console.log(`Commit ${commitId1}: "${commitData.message}"`);

    let changesFound = false;

    const trackedPath = path.join(minigitPath, "tracked.json");
    const trackedFiles = fs.existsSync(trackedPath) ? JSON.parse(fs.readFileSync(trackedPath, 'utf-8')) : [];

    const allFiles = new Set([
      ...Object.keys(commitData.files),
      ...trackedFiles
    ]);

    for (const file of allFiles) {
      const absPath = path.resolve(file);
      const commitContent = commitData.files[file] || "";
      const workingExists = fs.existsSync(absPath);
      const workingContent = workingExists ? fs.readFileSync(absPath, 'utf-8') : "";

      if (!workingExists && commitContent) {
        // File deleted in working directory
        console.log(`\n${"=".repeat(60)}`);
        console.log(`File: ${file} (DELETED in working directory)`);
        console.log("=".repeat(60));
        const lines = commitContent.split('\n');
        lines.forEach((line, idx) => {
          console.log(`- ${String(idx + 1).padStart(4)} | ${line}`);
        });
        console.log();
        changesFound = true;
        continue;
      }

      if (workingExists && !commitContent) {
        // New file in working directory
        console.log(`\n${"=".repeat(60)}`);
        console.log(`File: ${file} (NEW FILE)`);
        console.log("=".repeat(60));
        const lines = workingContent.split('\n');
        lines.forEach((line, idx) => {
          console.log(`+ ${String(idx + 1).padStart(4)} | ${line}`);
        });
        console.log();
        changesFound = true;
        continue;
      }

      if (workingContent !== commitContent) {
        const diffResult = computeLCSDiff(commitContent, workingContent);
        console.log(formatDiff(diffResult, file));
        changesFound = true;
      }
    }

    if (!changesFound) {
      console.log('\nNo changes detected. Working directory is clean.\n');
    }

    return;
  }

  // Case 2: Two commit IDs provided - compare two commits
  const commit1Data = getCommitData(minigitPath, commitId1);
  const commit2Data = getCommitData(minigitPath, commitId2);

  if (!commit1Data) {
    console.error(`Commit ${commitId1} not found.`);
    return;
  }

  if (!commit2Data) {
    console.error(`Commit ${commitId2} not found.`);
    return;
  }

  console.log(`\nComparing: Commit ${commitId1} ↔ Commit ${commitId2}`);
  console.log(`Commit ${commitId1}: "${commit1Data.message}"`);
  console.log(`Commit ${commitId2}: "${commit2Data.message}"`);

  // Get all unique files from both commits
  const allFiles = new Set([
    ...Object.keys(commit1Data.files),
    ...Object.keys(commit2Data.files)
  ]);

  let changesFound = false;

  for (const file of allFiles) {
    const content1 = commit1Data.files[file] || "";
    const content2 = commit2Data.files[file] || "";

    if (content1 !== content2) {
      if (!content1) {
        // New file in commit2
        console.log(`\n${"=".repeat(60)}`);
        console.log(`File: ${file} (NEW in commit ${commitId2})`);
        console.log("=".repeat(60));
        const lines = content2.split("\n");
        lines.forEach((line, idx) => {
          console.log(`+ ${String(idx + 1).padStart(4)} | ${line}`);
        });
        console.log();
      } else if (!content2) {
        // File deleted in commit2
        console.log(`\n${"=".repeat(60)}`);
        console.log(`File: ${file} (DELETED in commit ${commitId2})`);
        console.log("=".repeat(60));
        const lines = content1.split("\n");
        lines.forEach((line, idx) => {
          console.log(`- ${String(idx + 1).padStart(4)} | ${line}`);
        });
        console.log();
      } else {
        // File modified
        const diffResult = computeLCSDiff(content1, content2);
        console.log(formatDiff(diffResult, file));
      }
      changesFound = true;
    }
  }

  if (!changesFound) {
    console.log("\nNo differences found between these commits.\n");
  }
}

module.exports = diff;