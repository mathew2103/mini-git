#!/usr/bin/env node

const args = process.argv.slice(2);
const cmd = args[0];

switch (cmd) {
  case 'init':
    console.log('wow')
     require('./commands/init')();
    break;
  case 'add':
    require('./commands/add')(args.slice(1));
    break;
  // ... other commands
  default:
    console.log("Unknown command:", cmd);
}
