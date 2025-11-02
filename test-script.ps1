# Mini-Git Test Script
# Run this script to test all mini-git commands

Write-Host "`n=== Testing Mini-Git ===" -ForegroundColor Cyan

# Clean up from previous test
if (Test-Path ".minigit") {
    Write-Host "`nCleaning up previous .minigit folder..." -ForegroundColor Yellow
    Remove-Item -Path ".minigit" -Recurse -Force
}

# Step 1: Initialize repository
Write-Host "`n1. Initializing mini-git..." -ForegroundColor Green
node .\mini-git.js init

# Step 2: Add test file
Write-Host "`n2. Adding test-demo.txt to tracking..." -ForegroundColor Green
node .\mini-git.js add test-demo.txt

# Step 3: Check tracked files
Write-Host "`n3. Contents of tracked.json:" -ForegroundColor Green
if (Test-Path ".minigit\tracked.json") {
    Get-Content ".minigit\tracked.json" -Raw
} else {
    Write-Host "tracked.json not found!" -ForegroundColor Red
}

# Step 4: Make first commit
Write-Host "`n4. Creating first commit..." -ForegroundColor Green
node .\mini-git.js commit "Initial commit with test file"

# Step 5: Check commit log
Write-Host "`n5. Contents of commit_log.json:" -ForegroundColor Green
if (Test-Path ".minigit\commit_log.json") {
    Get-Content ".minigit\commit_log.json" -Raw
} else {
    Write-Host "commit_log.json not found!" -ForegroundColor Red
}

# Step 6: Modify the file and commit again
Write-Host "`n6. Modifying test-demo.txt and creating second commit..." -ForegroundColor Green
Add-Content -Path "test-demo.txt" -Value "`nThis line was added after first commit."
node .\mini-git.js commit "Added new line to test file"

# Step 7: Check commit log again
Write-Host "`n7. Updated commit_log.json:" -ForegroundColor Green
if (Test-Path ".minigit\commit_log.json") {
    Get-Content ".minigit\commit_log.json" -Raw
} else {
    Write-Host "commit_log.json not found!" -ForegroundColor Red
}

# Step 8: List commits directory
Write-Host "`n8. Files in .minigit\commits directory:" -ForegroundColor Green
if (Test-Path ".minigit\commits") {
    Get-ChildItem ".minigit\commits"
} else {
    Write-Host "commits directory not found!" -ForegroundColor Red
}

Write-Host "`n=== Test Complete! ===" -ForegroundColor Cyan
Write-Host "`nTo clean up test artifacts, run:" -ForegroundColor Yellow
Write-Host "Remove-Item -Path '.minigit' -Recurse -Force" -ForegroundColor Yellow
