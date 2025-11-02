#!/usr/bin/env node

const args = process.argv.slice(2);
const cmd = args[0];

function showHelp() {
  console.log(`
Mini-Git - A Simple Version Control System

Usage: mini-git <command> [options]

Commands:
  init                          Initialize a new mini-git repository
  add <file>...                 Add file(s) to tracking
  remove <file>...              Remove file(s) from tracking
  commit <message>              Create a new commit with tracked files
  status                        Show the working tree status
  log                           Show commit history
  log --verbose                 Show commit history with file details
  diff [commitId1] [commitId2]  Show differences between commits or working directory
  branch                        List all branches
  branch <name>                 Create a new branch
  branch <name> --checkout      Create and switch to a new branch
  branch <name> --delete        Delete a branch
  checkout <branch>             Switch to a different branch
  merge <branch>                Merge a branch into current branch
  help                          Show this help message

Examples:
  mini-git init
  mini-git add file1.txt file2.txt
  mini-git commit "Initial commit"
  mini-git branch feature-x
  mini-git checkout feature-x
  mini-git merge main
  mini-git log --verbose
  mini-git diff
  `);
}

try {
  switch (cmd) {
    case 'init':
      require('./commands/init')();
      break;

    case 'add':
      if (args.length < 2) {
        console.error("Usage: mini-git add <file>...");
        process.exit(1);
      }
      require('./commands/add')(args.slice(1));
      break;

    case 'remove':
    case 'rm':
      if (args.length < 2) {
        console.error("Usage: mini-git remove <file>...");
        process.exit(1);
      }
      require('./commands/remove')(args.slice(1));
      break;

    case 'commit':
      const message = args.slice(1).join(" ");
      if (!message) {
        console.error("Usage: mini-git commit <message>");
        process.exit(1);
      }
      require('./commands/commit')(message);
      break;

    case 'status':
      require('./commands/status')();
      break;

    case 'log':
      const verbose = args.includes('--verbose') || args.includes('-v');
      require('./commands/log')({ verbose });
      break;

    case 'diff':
      const commitId1 = args[1];
      const commitId2 = args[2];
      require('./commands/diff')(commitId1, commitId2);
      break;

    case 'branch':
      const branchName = args[1];
      const isCheckout = args.includes('--checkout') || args.includes('-c');
      const isDelete = args.includes('--delete') || args.includes('-d');
      const isCreate = args.includes('--create');
      
      require('./commands/branch')(branchName, { 
        checkout: isCheckout, 
        delete: isDelete,
        create: isCreate || !branchName
      });
      break;

    case 'checkout':
      if (args.length < 2) {
        console.error("Usage: mini-git checkout <branch>");
        process.exit(1);
      }
      require('./commands/branch')(args[1], {});
      break;

    case 'merge':
      if (args.length < 2) {
        console.error("Usage: mini-git merge <branch>");
        process.exit(1);
      }
      require('./commands/merge')(args[1]);
      break;

    case 'help':
    case '--help':
    case '-h':
      showHelp();
      break;

    case undefined:
      showHelp();
      break;

    default:
      console.log(`Unknown command: ${cmd}`);
      console.log("Run 'mini-git help' for usage information.");
      process.exit(1);
  }
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}