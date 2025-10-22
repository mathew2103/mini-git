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
}

module.exports = init;

