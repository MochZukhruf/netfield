<#
.SYNOPSIS
  AEGIS Lab Windows Telemetry Collector (FR-02 / FR-03 / NFR-04 / SEC-08).
  Collects authorized Windows Security Event Log (4624/4625/4720/4672/4726) and Sysmon Operational
  (EventID 1/3/11) events, persists checkpoints + local JSONL disk spool, and pushes bounded HTTPS
  batches + heartbeats to AEGIS. No covert collection or remote shell capability.

.EXAMPLE
  # 1. Enroll once using an expiring one-time token generated in AEGIS Settings:
  .\aegis-windows-collector.ps1 -ServerUrl "https://netfield-rose.vercel.app" -EnrollToken "aegis_enr_..."

.EXAMPLE
  # 2. Run continuous collection with local spool & heartbeat:
  .\aegis-windows-collector.ps1 -ServerUrl "https://netfield-rose.vercel.app" -IntervalSeconds 15

.EXAMPLE
  # 3. Cleanly uninstall local state and spool (SEC-08):
  .\aegis-windows-collector.ps1 -Uninstall
#>
[CmdletBinding()]
param(
  [string]$ServerUrl = "https://netfield-rose.vercel.app",
  [string]$EnrollToken = "",
  [int]$IntervalSeconds = 15,
  [int]$BatchSize = 50,
  [switch]$RunOnce,
  [switch]$Uninstall
)

$ErrorActionPreference = "Stop"
$AgentVersion = "0.3.0-win-ps"
$StateDir = Join-Path $env:LOCALAPPDATA "aegis-agent"
$StateFile = Join-Path $StateDir "state.json"
$SpoolFile = Join-Path $StateDir "spool.jsonl"

if ($Uninstall) {
  if (Test-Path $StateDir) {
    Remove-Item -Path $StateDir -Recurse -Force
    Write-Host "[AEGIS] Cleanly removed local agent credentials, checkpoints, and spool at $StateDir"
  } else {
    Write-Host "[AEGIS] No local agent state found at $StateDir"
  }
  exit 0
}

New-Item -ItemType Directory -Path $StateDir -Force | Out-Null

function Get-MachineId {
  try {
    $reg = Get-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Cryptography" -Name "MachineGuid" -ErrorAction Stop
    if ($reg.MachineGuid) { return "win-guid-$($reg.MachineGuid)" }
  } catch {}
  return "win-host-$($env:COMPUTERNAME.ToLowerInvariant())"
}

function Load-State {
  if (-not (Test-Path $StateFile)) { return $null }
  return Get-Content -Path $StateFile -Raw | ConvertFrom-Json
}

function Save-State($stateObj) {
  $stateObj | ConvertTo-Json -Depth 6 | Set-Content -Path $StateFile -Encoding UTF8
}

$base = $ServerUrl.TrimEnd("/")

if ($EnrollToken) {
  $machineId = Get-MachineId
  $osCaption = (Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue).Caption
  if (-not $osCaption) { $osCaption = [System.Environment]::OSVersion.VersionString }

  Write-Host "[AEGIS] Enrolling authorized lab host '$($env:COMPUTERNAME)' ($machineId) to $base ..."
  $payload = @{
    enrollment_token = $EnrollToken
    hostname         = $env:COMPUTERNAME
    os_family        = "windows"
    os_version       = $osCaption
    machine_id       = $machineId
    agent_version    = $AgentVersion
  } | ConvertTo-Json -Compress

  $resp = Invoke-RestMethod -Uri "$base/api/v1/agents/enroll" -Method POST -ContentType "application/json" -Body $payload
  $state = [pscustomobject]@{
    agent_id      = $resp.agent_id
    asset_id      = $resp.asset_id
    agent_api_key = $resp.agent_api_key
    machine_id    = $machineId
    epoch         = 1
    checkpoints   = [pscustomobject]@{
      "windows.security" = 0
      "windows.sysmon"   = 0
    }
  }
  Save-State $state
  Write-Host "[AEGIS] Enrollment succeeded! agent_id=$($resp.agent_id) asset_id=$($resp.asset_id)"
  Write-Host "[AEGIS] Local state written to $StateFile"
  if ($RunOnce) { exit 0 }
}

$state = Load-State
if (-not $state -or -not $state.agent_api_key) {
  throw "Agent is not enrolled. Run with -EnrollToken 'aegis_enr_...' first."
}

function Append-SpoolRecord($record) {
  ($record | ConvertTo-Json -Depth 6 -Compress) | Add-Content -Path $SpoolFile -Encoding UTF8
}

function Collect-WinChannel {
  param(
    [string]$LogName,
    [string]$ChannelKey,
    [int[]]$EventIds,
    [long]$LastRecordId
  )
  $maxSeen = $LastRecordId
  try {
    $events = Get-WinEvent -FilterHashtable @{ LogName = $LogName; Id = $EventIds } -MaxEvents 40 -ErrorAction Stop |
      Where-Object { $_.RecordId -gt $LastRecordId } |
      Sort-Object RecordId
  } catch {
    return $maxSeen
  }

  foreach ($ev in $events) {
    $xml = [xml]$ev.ToXml()
    $fields = @{ EventID = $ev.Id; RecordId = $ev.RecordId; Provider = $ev.ProviderName }
    foreach ($node in $xml.Event.EventData.Data) {
      if ($node.Name) { $fields[$node.Name] = "$($node.'#text')" }
    }
    $rec = @{
      source_channel  = $ChannelKey
      epoch           = [int]$state.epoch
      source_event_id = "$ChannelKey-$($ev.RecordId)"
      observed_at     = $ev.TimeCreated.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
      hostname        = $env:COMPUTERNAME
      os              = "windows"
      raw_payload     = $fields
    }
    Append-SpoolRecord $rec
    if ($ev.RecordId -gt $maxSeen) { $maxSeen = $ev.RecordId }
  }
  return $maxSeen
}

function Flush-Spool {
  if (-not (Test-Path $SpoolFile)) { return 0 }
  $lines = @(Get-Content -Path $SpoolFile -Encoding UTF8 | Where-Object { $_.Trim().Length -gt 0 })
  if ($lines.Count -eq 0) { return 0 }

  $take = [Math]::Min($BatchSize, $lines.Count)
  $batchRecords = @()
  for ($i = 0; $i -lt $take; $i++) {
    $batchRecords += ($lines[$i] | ConvertFrom-Json)
  }

  $remaining = $lines.Count - $take
  $body = @{
    hostname    = $env:COMPUTERNAME
    os          = "windows"
    spool_depth = $remaining
    records     = $batchRecords
  } | ConvertTo-Json -Depth 8 -Compress

  $headers = @{ Authorization = "Bearer $($state.agent_api_key)" }
  try {
    $res = Invoke-RestMethod -Uri "$base/api/v1/ingest/batch" -Method POST -Headers $headers -ContentType "application/json" -Body $body
    if ($remaining -gt 0) {
      $lines[$take..($lines.Count - 1)] | Set-Content -Path $SpoolFile -Encoding UTF8
    } else {
      Clear-Content -Path $SpoolFile -ErrorAction SilentlyContinue
    }
    Write-Host "[AEGIS] Flushed batch: accepted=$($res.accepted) dedup=$($res.deduplicated) quarantined=$($res.quarantined) remaining_spool=$remaining"
    return $remaining
  } catch {
    Write-Warning "[AEGIS] Ingest unreachable — retaining $($lines.Count) records safely in local spool ($($_.Exception.Message))"
    return $lines.Count
  }
}

function Send-Heartbeat([int]$SpoolDepth) {
  $headers = @{ Authorization = "Bearer $($state.agent_api_key)" }
  $body = @{
    spool_depth   = $SpoolDepth
    agent_version = $AgentVersion
    hostname      = $env:COMPUTERNAME
    checkpoints   = @(
      @{ source_channel = "windows.security"; epoch = [int]$state.epoch; last_source_event_id = "windows.security-$($state.checkpoints.'windows.security')" },
      @{ source_channel = "windows.sysmon";   epoch = [int]$state.epoch; last_source_event_id = "windows.sysmon-$($state.checkpoints.'windows.sysmon')" }
    )
  } | ConvertTo-Json -Depth 6 -Compress

  try {
    $null = Invoke-RestMethod -Uri "$base/api/v1/agents/heartbeat" -Method POST -Headers $headers -ContentType "application/json" -Body $body
  } catch {
    Write-Warning "[AEGIS] Heartbeat failed: $($_.Exception.Message)"
  }
}

Write-Host "[AEGIS] Collector active (agent_id=$($state.agent_id), interval=${IntervalSeconds}s). Press Ctrl+C to stop."
do {
  $secNext = Collect-WinChannel -LogName "Security" -ChannelKey "windows.security" -EventIds @(4624, 4625, 4720, 4672, 4726) -LastRecordId ([long]$state.checkpoints."windows.security")
  $sysNext = Collect-WinChannel -LogName "Microsoft-Windows-Sysmon/Operational" -ChannelKey "windows.sysmon" -EventIds @(1, 3, 11) -LastRecordId ([long]$state.checkpoints."windows.sysmon")

  if ($secNext -ne $state.checkpoints."windows.security" -or $sysNext -ne $state.checkpoints."windows.sysmon") {
    $state.checkpoints."windows.security" = $secNext
    $state.checkpoints."windows.sysmon" = $sysNext
    Save-State $state
  }

  $depth = Flush-Spool
  Send-Heartbeat -SpoolDepth $depth

  if (-not $RunOnce) { Start-Sleep -Seconds $IntervalSeconds }
} while (-not $RunOnce)
