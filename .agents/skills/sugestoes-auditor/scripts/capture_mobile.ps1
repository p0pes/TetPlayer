param(
    [ValidateSet("status", "launch", "capture", "dump", "tap", "swipe", "back", "key", "size")]
    [string]$Action = "status",
    [string]$Serial = "",
    [string]$Package = "",
    [string]$OutputPath = "",
    [int]$X = 0,
    [int]$Y = 0,
    [int]$X2 = 0,
    [int]$Y2 = 0,
    [int]$DurationMs = 300,
    [int]$KeyCode = 4,
    [int]$DelayMs = 700
)

$ErrorActionPreference = "Stop"

function Resolve-AdbPath {
    $cmd = Get-Command adb -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidates = @(
        (Join-Path $env:ANDROID_HOME "platform-tools\adb.exe"),
        (Join-Path $env:ANDROID_SDK_ROOT "platform-tools\adb.exe"),
        (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe")
    )
    foreach ($p in $candidates) {
        if (-not [string]::IsNullOrWhiteSpace($p) -and (Test-Path $p)) {
            return $p
        }
    }
    return $null
}

function Resolve-EmulatorPath {
    $cmd = Get-Command emulator -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidates = @(
        (Join-Path $env:ANDROID_HOME "emulator\emulator.exe"),
        (Join-Path $env:LOCALAPPDATA "Android\Sdk\emulator\emulator.exe")
    )
    foreach ($p in $candidates) {
        if (-not [string]::IsNullOrWhiteSpace($p) -and (Test-Path $p)) {
            return $p
        }
    }
    return $null
}

$AdbExe = Resolve-AdbPath
if (-not $AdbExe) {
    Write-Error "ADB nao encontrado no PATH nem no Android SDK padrao (%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe)."
    exit 1
}

function Invoke-Adb {
    param([string[]]$ArgsList)
    $fullArgs = @()
    if (-not [string]::IsNullOrWhiteSpace($Serial)) {
        $fullArgs += @("-s", $Serial)
    }
    $fullArgs += $ArgsList
    $output = & $AdbExe @fullArgs 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "ADB falhou ($LASTEXITCODE): $($output -join ' ')"
    }
    return $output
}

function Get-ConnectedDevices {
    $lines = & $AdbExe devices 2>&1
    $devices = @()
    foreach ($line in $lines) {
        if ($line -match "^([^\s]+)\s+(device|offline|unauthorized)$") {
            $devices += [ordered]@{
                serial = $Matches[1]
                state  = $Matches[2]
            }
        }
    }
    return $devices
}

function Resolve-ActiveSerial {
    if (-not [string]::IsNullOrWhiteSpace($Serial)) { return $Serial }
    $ready = @(Get-ConnectedDevices | Where-Object { $_.state -eq "device" })
    if ($ready.Count -eq 0) {
        throw "Nenhum dispositivo ou emulador Android autorizado conectado via ADB."
    }
    return $ready[0].serial
}

function Resolve-TetPackage {
    if (-not [string]::IsNullOrWhiteSpace($Package)) { return $Package }
    $pkgs = Invoke-Adb @("shell", "pm", "list", "packages", "com.tetplayer.mobile")
    $installed = @()
    foreach ($line in $pkgs) {
        if ($line -match "^package:(.+)$") {
            $installed += $Matches[1].Trim()
        }
    }
    if ($installed -contains "com.tetplayer.mobile.debug") {
        return "com.tetplayer.mobile.debug"
    }
    if ($installed -contains "com.tetplayer.mobile") {
        return "com.tetplayer.mobile"
    }
    return $null
}

function Capture-RawScreencap {
    param([string]$TargetSerial, [string]$DestPath)
    $dir = Split-Path -Parent $DestPath
    if (-not [string]::IsNullOrWhiteSpace($dir) -and -not (Test-Path $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }

    # Copia binaria pura via .NET Process para evitar corrupcao UTF-16/CRLF do redirecionamento no PowerShell 5.1
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $AdbExe
    $psi.Arguments = "-s $TargetSerial exec-out screencap -p"
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()

    $fs = [System.IO.File]::Create($DestPath)
    try {
        $proc.StandardOutput.BaseStream.CopyTo($fs)
    } finally {
        $fs.Close()
    }

    $stderr = $proc.StandardError.ReadToEnd()
    $proc.WaitForExit()
    if ($proc.ExitCode -ne 0) {
        throw "Falha ao capturar screencap ($($proc.ExitCode)): $stderr"
    }
}

switch ($Action) {
    "status" {
        $devices = @(Get-ConnectedDevices)
        $ready = @($devices | Where-Object { $_.state -eq "device" })
        $avds = @()
        $emu = Resolve-EmulatorPath
        if ($emu) {
            $avdOut = & $emu -list-avds 2>$null
            if ($avdOut) { $avds = @($avdOut | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }) }
        }
        $pkg = $null
        $wmSize = $null
        if ($ready.Count -gt 0) {
            if ([string]::IsNullOrWhiteSpace($Serial)) { $Serial = $ready[0].serial }
            $pkg = Resolve-TetPackage
            $sizeOut = Invoke-Adb @("shell", "wm", "size")
            $wmSize = ($sizeOut -join " ").Trim()
        }
        [ordered]@{
            adbPath          = $AdbExe
            devices          = $devices
            readyCount       = $ready.Count
            availableAvds    = $avds
            installedPackage = $pkg
            screenSize       = $wmSize
        } | ConvertTo-Json -Depth 4 -Compress
    }

    "launch" {
        $Serial = Resolve-ActiveSerial
        $pkg = Resolve-TetPackage
        if (-not $pkg) {
            Write-Error "TetPlayer Mobile nao instalado no dispositivo $Serial (com.tetplayer.mobile[.debug])."
            exit 1
        }
        Invoke-Adb @("shell", "am", "start", "-n", "$pkg/com.tetplayer.mobile.MainActivity") | Out-Null
        Start-Sleep -Milliseconds ([Math]::Max($DelayMs, 1500))
        [ordered]@{ ok = $true; serial = $Serial; package = $pkg } | ConvertTo-Json -Compress
    }

    "capture" {
        if ([string]::IsNullOrWhiteSpace($OutputPath)) {
            Write-Error "Informe -OutputPath para salvar o screenshot PNG."
            exit 1
        }
        $Serial = Resolve-ActiveSerial
        Capture-RawScreencap -TargetSerial $Serial -DestPath $OutputPath
        $bytes = (Get-Item $OutputPath).Length
        [ordered]@{ ok = $true; serial = $Serial; outputPath = $OutputPath; bytes = $bytes } | ConvertTo-Json -Compress
    }

    "dump" {
        if ([string]::IsNullOrWhiteSpace($OutputPath)) {
            Write-Error "Informe -OutputPath para salvar o XML de hierarquia da UI."
            exit 1
        }
        $Serial = Resolve-ActiveSerial
        $dir = Split-Path -Parent $OutputPath
        if (-not [string]::IsNullOrWhiteSpace($dir) -and -not (Test-Path $dir)) {
            New-Item -ItemType Directory -Path $dir -Force | Out-Null
        }
        Invoke-Adb @("shell", "uiautomator", "dump", "/sdcard/tetplayer_ui_dump.xml") | Out-Null
        Invoke-Adb @("pull", "/sdcard/tetplayer_ui_dump.xml", $OutputPath) | Out-Null
        Invoke-Adb @("shell", "rm", "-f", "/sdcard/tetplayer_ui_dump.xml") | Out-Null
        [ordered]@{ ok = $true; serial = $Serial; outputPath = $OutputPath } | ConvertTo-Json -Compress
    }

    "tap" {
        $Serial = Resolve-ActiveSerial
        Invoke-Adb @("shell", "input", "tap", "$X", "$Y") | Out-Null
        Start-Sleep -Milliseconds $DelayMs
        [ordered]@{ ok = $true; action = "tap"; x = $X; y = $Y } | ConvertTo-Json -Compress
    }

    "swipe" {
        $Serial = Resolve-ActiveSerial
        Invoke-Adb @("shell", "input", "swipe", "$X", "$Y", "$X2", "$Y2", "$DurationMs") | Out-Null
        Start-Sleep -Milliseconds $DelayMs
        [ordered]@{ ok = $true; action = "swipe"; from = @($X, $Y); to = @($X2, $Y2) } | ConvertTo-Json -Compress
    }

    "back" {
        $Serial = Resolve-ActiveSerial
        Invoke-Adb @("shell", "input", "keyevent", "4") | Out-Null
        Start-Sleep -Milliseconds $DelayMs
        [ordered]@{ ok = $true; action = "back" } | ConvertTo-Json -Compress
    }

    "key" {
        $Serial = Resolve-ActiveSerial
        Invoke-Adb @("shell", "input", "keyevent", "$KeyCode") | Out-Null
        Start-Sleep -Milliseconds $DelayMs
        [ordered]@{ ok = $true; action = "key"; keyCode = $KeyCode } | ConvertTo-Json -Compress
    }

    "size" {
        $Serial = Resolve-ActiveSerial
        $sizeOut = Invoke-Adb @("shell", "wm", "size")
        [ordered]@{ ok = $true; serial = $Serial; raw = ($sizeOut -join " ").Trim() } | ConvertTo-Json -Compress
    }
}
