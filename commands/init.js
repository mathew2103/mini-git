const fs = require('fs');
const path = require('path');

function init() {
const minigitPath = path.join(process.cwd(), '.minigit');

if (!fs.existsSync(minigitPath)) {
    fs.mkdirSync(minigitPath);
    console.log('.minigit folder created');
} else {
    console.log('.minigit folder already exists');
}

    // Ensure branches folder exists
    const branchesDir = path.join(minigitPath, 'branches');
    if (!fs.existsSync(branchesDir)) {
        fs.mkdirSync(branchesDir);
    }

    // Initialize meta.json with main branch if missing
    const metaPath = path.join(minigitPath, 'meta.json');
    if (!fs.existsSync(metaPath)) {
        const meta = {
            nextCommitId: 1,
            branches: {
                current: 'main',
                list: ['main']
            }
        };
        fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
    }

    // Ensure main branch log exists
    const mainLogPath = path.join(branchesDir, 'main.json');
    if (!fs.existsSync(mainLogPath)) {
        fs.writeFileSync(mainLogPath, JSON.stringify([], null, 2));
    }
}

module.exports = init;

