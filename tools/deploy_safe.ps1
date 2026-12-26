# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: Apache-2.0
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# Safe production deploy wrapper for real2dsim.com.
# Enforces:
#   1. Clean committed git revision (refuses dirty working tree).
#   2. Runs unit + security + Anti-REA dist/ IP checks BEFORE deploy.
#   3. Pins wrangler version (never unpinned latest).
#   4. Requires explicit -ConfirmLiveDeploy switch (cannot deploy accidentally).
# Usage:
#   powershell -ExecutionPolicy Bypass -File tools\deploy_safe.ps1 [-Commit HEAD] [-ConfirmLiveDeploy]
param(
  [string]$Commit = "HEAD",
  [switch]$ConfirmLiveDeploy
)
$ErrorActionPreference = "Stop"
$PinnedVersion = "4.177.0"
$Wrangler = "wrangler@$PinnedVersion"
$Root = Split-Path -Parent $PSScriptRoot

$Dirty = git -C $Root status --porcelain
if ($Dirty) {
  throw "Refusing to deploy from a dirty working tree. Commit cleanly first (or specify a clean worktree)."
}

$Sha = (git -C $Root rev-parse --verify "$Commit^{commit}").Trim()
if ($LASTEXITCODE -ne 0) { throw "Unknown commit $Commit" }

Write-Host "Running pre-deploy verification gates for $($Sha.Substring(0, 8))..."
Push-Location $Root
try {
  node test/server.mjs
  if ($LASTEXITCODE -ne 0) { throw "test/server.mjs failed: NOT deploying" }
  node test/security_ip.mjs
  if ($LASTEXITCODE -ne 0) { throw "test/security_ip.mjs failed: NOT deploying" }
  node tools/build_site.mjs
  if ($LASTEXITCODE -ne 0) { throw "tools/build_site.mjs failed: NOT deploying" }
  node tools/check_dist_ip.mjs
  if ($LASTEXITCODE -ne 0) { throw "tools/check_dist_ip.mjs (Anti-REA gate) failed: NOT deploying" }

  if (-not $ConfirmLiveDeploy) {
    Write-Host "DRY RUN PASSED for $($Sha.Substring(0, 8)). Re-run with -ConfirmLiveDeploy to push live."
    exit 0
  }

  $globalWrangler = Get-Command wrangler -ErrorAction SilentlyContinue
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $verOut = if ($globalWrangler) { (& wrangler --version 2>&1 | Out-String) } else { "" }
    if ($globalWrangler -and ($verOut -match [regex]::Escape($PinnedVersion))) {
      & wrangler deploy
    } else {
      & npx.cmd --yes $Wrangler deploy
    }
    $deployCode = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prevEap
  }
  if ($deployCode -ne 0) { throw "wrangler deploy failed (exit $deployCode)" }
  Write-Host "DEPLOYED $($Sha.Substring(0, 8)) cleanly."
} finally {
  Pop-Location
}
