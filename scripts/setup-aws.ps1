<#
.SYNOPSIS
    Provisions AWS resources for "Janki Ghat Seva" in Mumbai (ap-south-1).

.DESCRIPTION
    1. Verifies CLI access (aws sts get-caller-identity).
    2. Creates DynamoDB table JankiGhatBookings (PAY_PER_REQUEST) with GSI ArrivalDateIndex
       (arrivalDate HASH + arrivalSlot RANGE, projection ALL) and waits until it is ACTIVE.
    3. Creates least-privilege IAM user janki-ghat-seva-app-user with an inline policy
       (PutItem/GetItem/UpdateItem/Query/Scan on the table and its indexes only), generates an
       access key for it, and creates the Amplify SSR service role JankiGhatSevaAmplifySSRRole
       with the same DynamoDB policy.
    4. Writes APP_AWS_* credentials, AWS_REGION, DYNAMODB_TABLE_NAME and USE_LOCAL_DB=false into
       .env.local. Other keys already in that file are preserved.

    The global AWS CLI default region is never changed: every AWS call passes --region explicitly.
    The access key secret is never printed. Re-running is safe: existing resources are reused and
    a second access key is not created while the saved one is still valid.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\setup-aws.ps1
#>
[CmdletBinding()]
param(
    [string]$Region           = "ap-south-1",
    [string]$TableName        = "JankiGhatBookings",
    [string]$AppUserName      = "janki-ghat-seva-app-user",
    [string]$AmplifyRoleName  = "JankiGhatSevaAmplifySSRRole",
    [string]$InlinePolicyName = "JankiGhatBookingsDynamoAccess"
)

$ErrorActionPreference = "Stop"
$Utf8NoBom   = New-Object System.Text.UTF8Encoding($false)
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$EnvFile     = Join-Path $ProjectRoot ".env.local"
$TempDir     = Join-Path ([System.IO.Path]::GetTempPath()) ("jgs-setup-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $TempDir | Out-Null

function Write-Step([string]$Text) { Write-Host "`n==> $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text)   { Write-Host "    [ok] $Text" -ForegroundColor Green }
function Write-Warn([string]$Text) { Write-Host "    [warn] $Text" -ForegroundColor Yellow }

# Runs the AWS CLI with --region always passed explicitly. Returns exit code and combined output text.
function Invoke-Aws {
    param([string[]]$Arguments, [switch]$AllowFailure)
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $raw  = & aws @Arguments "--region" $Region 2>&1
        $code = $LASTEXITCODE
    }
    finally { $ErrorActionPreference = $prev }
    $text = (@($raw) | ForEach-Object { "$_" }) -join "`n"
    if ($code -ne 0 -and -not $AllowFailure) {
        throw "aws $($Arguments -join ' ') failed (exit $code):`n$text"
    }
    return [pscustomobject]@{ ExitCode = $code; Text = $text.Trim() }
}

# Writes a JSON document to the temp folder and returns a file:// friendly path (forward slashes).
function Save-Json([string]$FileName, $Object) {
    $path = Join-Path $TempDir $FileName
    $json = ConvertTo-Json -InputObject $Object -Depth 10
    [System.IO.File]::WriteAllText($path, $json, $Utf8NoBom)
    return ($path -replace '\\', '/')
}

function Get-EnvValue([string]$Key) {
    if (-not (Test-Path $EnvFile)) { return $null }
    $pattern = "^\s*$([regex]::Escape($Key))\s*="
    $line = Get-Content $EnvFile | Where-Object { $_ -match $pattern } | Select-Object -First 1
    if ($line) { return ($line -split "=", 2)[1].Trim() }
    return $null
}

function Set-EnvValue([string]$Key, [string]$Value) {
    $lines   = @()
    if (Test-Path $EnvFile) { $lines = @(Get-Content $EnvFile) }
    $pattern = "^\s*$([regex]::Escape($Key))\s*="
    $found   = $false
    $out = @(foreach ($l in $lines) {
        if ($l -match $pattern) { $found = $true; "$Key=$Value" } else { $l }
    })
    if (-not $found) { $out += "$Key=$Value" }
    [System.IO.File]::WriteAllLines($EnvFile, [string[]]$out, $Utf8NoBom)
}

try {
    # ------------------------------------------------------------------ 1. CLI access
    Write-Step "1/5 Verify AWS CLI access (admin profile)"
    $identity = (Invoke-Aws @("sts", "get-caller-identity", "--output", "json")).Text | ConvertFrom-Json
    $AccountId = $identity.Account
    Write-Ok "Account $AccountId | caller $($identity.Arn)"

    # ------------------------------------------------------------------ 2. DynamoDB
    Write-Step "2/5 DynamoDB table '$TableName' in $Region"
    $tables = (Invoke-Aws @("dynamodb", "list-tables", "--output", "json")).Text | ConvertFrom-Json
    if ($tables.TableNames -contains $TableName) {
        Write-Ok "Table already exists - reusing it."
    }
    else {
        $gsiFile = Save-Json "gsi.json" @(
            @{
                IndexName  = "ArrivalDateIndex"
                KeySchema  = @(
                    @{ AttributeName = "arrivalDate"; KeyType = "HASH" },
                    @{ AttributeName = "arrivalSlot"; KeyType = "RANGE" }
                )
                Projection = @{ ProjectionType = "ALL" }
            }
        )
        Invoke-Aws @(
            "dynamodb", "create-table",
            "--table-name", $TableName,
            "--billing-mode", "PAY_PER_REQUEST",
            "--attribute-definitions", "AttributeName=bookingId,AttributeType=S", "AttributeName=arrivalDate,AttributeType=S", "AttributeName=arrivalSlot,AttributeType=S",
            "--key-schema", "AttributeName=bookingId,KeyType=HASH",
            "--global-secondary-indexes", "file://$gsiFile",
            "--output", "json"
        ) | Out-Null
        Write-Ok "CreateTable submitted."
    }

    Invoke-Aws @("dynamodb", "wait", "table-exists", "--table-name", $TableName) | Out-Null
    Write-Ok "Table is ACTIVE."

    $gsiStatus = $null
    $deadline  = (Get-Date).AddMinutes(10)
    do {
        $desc      = (Invoke-Aws @("dynamodb", "describe-table", "--table-name", $TableName, "--output", "json")).Text | ConvertFrom-Json
        $gsiStatus = ($desc.Table.GlobalSecondaryIndexes | Where-Object { $_.IndexName -eq "ArrivalDateIndex" }).IndexStatus
        if ($gsiStatus -eq "ACTIVE") { break }
        Start-Sleep -Seconds 10
    } while ((Get-Date) -lt $deadline)
    if ($gsiStatus -ne "ACTIVE") { throw "GSI ArrivalDateIndex is not ACTIVE yet (status: $gsiStatus). Re-run this script in a minute." }
    Write-Ok "GSI ArrivalDateIndex is ACTIVE."
    $TableArn = $desc.Table.TableArn

    # ------------------------------------------------------------------ 3. IAM
    Write-Step "3/5 Least-privilege IAM user '$AppUserName' (IAM is global; --region passed for consistency)"

    $dynamoPolicy = @{
        Version   = "2012-10-17"
        Statement = @(
            @{
                Sid      = "JankiGhatBookingsAccess"
                Effect   = "Allow"
                Action   = @("dynamodb:PutItem", "dynamodb:GetItem", "dynamodb:UpdateItem", "dynamodb:Query", "dynamodb:Scan")
                Resource = @(
                    "arn:aws:dynamodb:${Region}:${AccountId}:table/$TableName",
                    "arn:aws:dynamodb:${Region}:${AccountId}:table/$TableName/index/*"
                )
            }
        )
    }
    $policyFile = Save-Json "app-policy.json" $dynamoPolicy

    $userCheck = Invoke-Aws @("iam", "get-user", "--user-name", $AppUserName, "--output", "json") -AllowFailure
    if ($userCheck.ExitCode -eq 0) {
        Write-Ok "User exists - reusing it."
    }
    elseif ($userCheck.Text -match "NoSuchEntity") {
        Invoke-Aws @("iam", "create-user", "--user-name", $AppUserName, "--tags", "Key=project,Value=janki-ghat-seva") | Out-Null
        Start-Sleep -Seconds 5
        Write-Ok "User created."
    }
    else {
        throw "Unexpected error from iam get-user: $($userCheck.Text)"
    }

    Invoke-Aws @("iam", "put-user-policy", "--user-name", $AppUserName, "--policy-name", $InlinePolicyName, "--policy-document", "file://$policyFile") | Out-Null
    Write-Ok "Inline policy '$InlinePolicyName' applied (table + indexes only)."

    $keysObj = (Invoke-Aws @("iam", "list-access-keys", "--user-name", $AppUserName, "--output", "json")).Text | ConvertFrom-Json
    $keyIds  = @($keysObj.AccessKeyMetadata | ForEach-Object { $_.AccessKeyId })
    $localKeyId = Get-EnvValue "APP_AWS_ACCESS_KEY_ID"

    if ($localKeyId -and ($keyIds -contains $localKeyId)) {
        Write-Ok "Access key ending in ...$($localKeyId.Substring($localKeyId.Length - 4)) already saved in .env.local - keeping it."
    }
    elseif ($keyIds.Count -eq 0) {
        $newKey = (Invoke-Aws @("iam", "create-access-key", "--user-name", $AppUserName, "--output", "json")).Text | ConvertFrom-Json
        Set-EnvValue "APP_AWS_ACCESS_KEY_ID"     $newKey.AccessKey.AccessKeyId
        Set-EnvValue "APP_AWS_SECRET_ACCESS_KEY" $newKey.AccessKey.SecretAccessKey
        Write-Ok "New access key created and saved to .env.local (secret not printed)."
        $newKey = $null
    }
    else {
        Write-Warn "The app user already has $($keyIds.Count) access key(s) but the secret is not saved locally."
        Write-Warn "Delete one: aws iam delete-access-key --user-name $AppUserName --access-key-id <ID> --region $Region"
        Write-Warn "Then re-run this script to create a fresh key."
    }

    # Amplify Hosting SSR service role (trust: amplify.amazonaws.com)
    $trustFile = Save-Json "amplify-trust.json" @{
        Version   = "2012-10-17"
        Statement = @(
            @{ Effect = "Allow"; Principal = @{ Service = "amplify.amazonaws.com" }; Action = "sts:AssumeRole" }
        )
    }
    $roleCheck = Invoke-Aws @("iam", "get-role", "--role-name", $AmplifyRoleName, "--output", "json") -AllowFailure
    if ($roleCheck.ExitCode -ne 0) {
        if ($roleCheck.Text -notmatch "NoSuchEntity") { throw "Unexpected error from iam get-role: $($roleCheck.Text)" }
        Invoke-Aws @("iam", "create-role", "--role-name", $AmplifyRoleName,
            "--assume-role-policy-document", "file://$trustFile",
            "--description", "Janki Ghat Seva - Amplify Hosting SSR compute role (DynamoDB bookings access)") | Out-Null
        Start-Sleep -Seconds 5
        Write-Ok "Amplify SSR role created."
    }
    else {
        Write-Ok "Amplify SSR role exists - refreshing its policy."
    }
    Invoke-Aws @("iam", "put-role-policy", "--role-name", $AmplifyRoleName, "--policy-name", $InlinePolicyName, "--policy-document", "file://$policyFile") | Out-Null
    $AmplifyRoleArn = ((Invoke-Aws @("iam", "get-role", "--role-name", $AmplifyRoleName, "--output", "json")).Text | ConvertFrom-Json).Role.Arn
    Write-Ok "Amplify role policy applied."

    # ------------------------------------------------------------------ 4. .env.local
    Write-Step "4/5 Updating .env.local"
    if (-not (Test-Path $EnvFile)) {
        [System.IO.File]::WriteAllText($EnvFile, "", $Utf8NoBom)
        Write-Ok "Created .env.local"
    }
    Set-EnvValue "AWS_REGION"          $Region
    Set-EnvValue "DYNAMODB_TABLE_NAME" $TableName
    Set-EnvValue "USE_LOCAL_DB"        "false"
    Write-Ok "AWS_REGION=$Region, DYNAMODB_TABLE_NAME=$TableName, USE_LOCAL_DB=false"

    # ------------------------------------------------------------------ 5. Verify
    Write-Step "5/5 Verification"
    $final = (Invoke-Aws @("dynamodb", "describe-table", "--table-name", $TableName, "--output", "json")).Text | ConvertFrom-Json
    Write-Ok "describe-table: status=$($final.Table.TableStatus), billing=$($final.Table.BillingModeSummary.BillingMode)"

    Write-Host ""
    Write-Host "Done." -ForegroundColor Green
    Write-Host "  Account          : $AccountId"
    Write-Host "  Region           : $Region (global CLI default untouched)"
    Write-Host "  Table ARN        : $TableArn"
    Write-Host "  App IAM user    : $AppUserName"
    Write-Host "  Amplify role ARN : $AmplifyRoleArn"
    Write-Host "  Credentials      : APP_AWS_* written to .env.local"
}
finally {
    if (Test-Path $TempDir) { Remove-Item -Recurse -Force $TempDir }
}
