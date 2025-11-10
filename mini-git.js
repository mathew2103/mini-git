#!/usr/bin/env node

const args = process.argv.slice(2);
const cmd = args[0];

switch (cmd) {
  case 'init':
     require('./commands/init')();
    break;
  case 'add':
    require('./commands/add')(args.slice(1));
    break;
  case 'commit':
    const message = args.slice(1).join(" ");
    require('./commands/commit')(message);
    break;
  case 'branch':
    const name = args[1];
    require('./commands/branch')(name);
    break;
  case 'merge':
    const source = args[1];
    require('./commands/merge')(source);
    break;
  case 'remove':
    require('./commands/remove')(args.slice(1));
    break;
  case 'diff':
      const commitId1 = args[1];
      const commitId2 = args[2];
      const diffOptions = {
        unified: args.includes('--unified') || args.includes('-u')
      };
      require('./commands/diff')(commitId1, commitId2, diffOptions);
      break;

  case 'revert':
    const commitId = args[1];
    require('./commands/revert')(commitId);
    break;

  // ... other commands
  default:
    console.log("Unknown command:", cmd);
}