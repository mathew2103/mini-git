const fs = require("fs");
const path = require("path");

function add(filepaths) {
  const minigitPath = path.join(process.cwd(), ".minigit");

  if (!fs.existsSync(minigitPath)) {
    throw Error("Minigit not initialized");
  }

  for (const filepath of filepaths) {
    const absoluteFilePath = path.resolve(filepath);

    if (!fs.existsSync(absoluteFilePath)) {
      console.error(`File or folder does not exist: ${filepath}`);
      continue;
    }

    const trackedFilesPath = path.join(minigitPath, "tracked.json");
    let trackedFiles = [];

    if (fs.existsSync(trackedFilesPath)) {
      trackedFiles = JSON.parse(fs.readFileSync(trackedFilesPath, "utf-8"));
    }

    function removeFile(file) {
      const relPath = path.relative(process.cwd(), file);
      const idx = trackedFiles.indexOf(relPath);
      if (idx !== -1) {
      trackedFiles.splice(idx, 1);
      console.log(`Stopped tracking: ${relPath}`);
      } else {
      console.log(`Not tracking: ${relPath}`);
      }
    }

    const stat = fs.statSync(absoluteFilePath);
    if (stat.isDirectory()) {
      const files = fs.readdirSync(absoluteFilePath);
      files.forEach((f) => {
      const fullPath = path.join(absoluteFilePath, f);
      if (fs.statSync(fullPath).isFile()) {
        removeFile(fullPath);
      }
      });
    } else if (stat.isFile()) {
      removeFile(absoluteFilePath);
    } else {
      console.error(`Not a valid file or directory: ${filepath}`);
      continue;
    }

    fs.writeFileSync(trackedFilesPath, JSON.stringify(trackedFiles, null, 2));
  }
  return 0;
}

module.exports = add;
