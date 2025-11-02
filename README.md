## Setup
Run this first
```
npm link
```

Next you can run cmds using this template:
```
mini-git <cmd>
```

## Commands

1. Init
    - Initializes minigit
    - Syntax: `mini-git init`

2. Add
    - Starts tracking a file
    - Syntax: `mini-git add <path>`

3. Remove
    - Stops tracking a file
    - Syntax: `mini-git remove <path>`

4. Commit
    - Commits all tracked files
    - Syntax: `mini-git commit`

5. Branch
    - Creates a branch
    - Syntax: `mini-git branch <branch-name>`

6. Merge
    - Merges a branch into main
    - Syntax `mini-git merge`

7. Diff
    - Shows difference in current working branch and main
    - Syntax: `mini-git diff`
    

> <small>If something doesnt work, try running `npm link`. This refreshes the commands.</small>

