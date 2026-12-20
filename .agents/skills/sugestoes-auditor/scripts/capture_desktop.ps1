param(
    [ValidateSet("status", "wait", "capture", "keys", "click", "resize", "maximize", "restore")]
    [string]$Action = "status",
    [string]$WindowTitle = "TetPlayer",
    [string]$OutputPath = "",
    [string]$Keys = "",
    [double]$RelX = 0.5,
    [double]$RelY = 0.5,
    [int]$Width = 1050,
    [int]$Height = 720,
    [int]$TimeoutSeconds = 90,
    [int]$DelayMs = 600
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

if (-not ("TetWin32" -as [type])) {
    Add-Type @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;

public class TetWindowInfo {
    public IntPtr Handle;
    public int ProcessId;
    public string ProcessName;
    public string Title;
    public int Left;
    public int Top;
    public int Width;
    public int Height;
}

public static class TetWin32 {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("dwmapi.dll")]
    private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, IntPtr lpdwProcessId);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("user32.dll")]
    private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);

    [DllImport("user32.dll")]
    public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);

    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();

    public const int SW_RESTORE = 9;
    public const int SW_MAXIMIZE = 3;
    public const uint PW_RENDERFULLCONTENT = 2;
    public const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    public const uint MOUSEEVENTF_LEFTUP = 0x0004;
    private const byte VK_MENU = 0x12;
    private const uint KEYEVENTF_KEYUP = 0x0002;

    public static void FocusWindow(IntPtr hWnd) {
        if (IsIconic(hWnd)) {
            ShowWindow(hWnd, SW_RESTORE);
        }
        IntPtr fg = GetForegroundWindow();
        uint curTid = GetCurrentThreadId();
        uint fgTid = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, IntPtr.Zero) : 0;
        uint targetTid = GetWindowThreadProcessId(hWnd, IntPtr.Zero);

        if (fgTid != 0 && fgTid != curTid) AttachThreadInput(curTid, fgTid, true);
        if (targetTid != 0 && targetTid != curTid) AttachThreadInput(curTid, targetTid, true);
        try {
            // Toque rapido em ALT libera a restricao de foco em segundo plano do Windows
            keybd_event(VK_MENU, 0, 0, UIntPtr.Zero);
            keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            BringWindowToTop(hWnd);
            SetForegroundWindow(hWnd);
        } finally {
            if (targetTid != 0 && targetTid != curTid) AttachThreadInput(curTid, targetTid, false);
            if (fgTid != 0 && fgTid != curTid) AttachThreadInput(curTid, fgTid, false);
        }
        System.Threading.Thread.Sleep(200);
    }

    public static RECT GetAccurateRect(IntPtr hWnd) {
        RECT rect;
        int hr = DwmGetWindowAttribute(hWnd, 9, out rect, Marshal.SizeOf(typeof(RECT)));
        if (hr != 0 || (rect.Right - rect.Left) <= 0 || (rect.Bottom - rect.Top) <= 0) {
            GetWindowRect(hWnd, out rect);
        }
        return rect;
    }

    public static TetWindowInfo FindTetPlayerWindow(string titleContains) {
        SetProcessDPIAware();
        var candidates = new List<TetWindowInfo>();
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            int len = GetWindowTextLength(hWnd);
            if (len <= 0) return true;
            var sb = new StringBuilder(len + 1);
            GetWindowText(hWnd, sb, sb.Capacity);
            string title = sb.ToString();
            if (title.IndexOf(titleContains, StringComparison.OrdinalIgnoreCase) < 0) return true;

            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            string procName = "";
            try {
                procName = Process.GetProcessById((int)pid).ProcessName;
            } catch {}

            RECT r = GetAccurateRect(hWnd);
            int w = r.Right - r.Left;
            int h = r.Bottom - r.Top;
            if (w < 120 || h < 60) return true;

            candidates.Add(new TetWindowInfo {
                Handle = hWnd,
                ProcessId = (int)pid,
                ProcessName = procName,
                Title = title,
                Left = r.Left,
                Top = r.Top,
                Width = w,
                Height = h
            });
            return true;
        }, IntPtr.Zero);

        // Prioriza o processo nativo do Tauri ("desktop" ou "TetPlayer") e evita terminais/editores/navegadores
        foreach (var c in candidates) {
            if (c.ProcessName.Equals("desktop", StringComparison.OrdinalIgnoreCase) ||
                c.ProcessName.Equals("TetPlayer", StringComparison.OrdinalIgnoreCase)) {
                return c;
            }
        }
        foreach (var c in candidates) {
            if (c.Title.Equals(titleContains, StringComparison.OrdinalIgnoreCase)) {
                return c;
            }
        }
        return null;
    }

    public static string CaptureWindowToPng(IntPtr hWnd, string outputPath) {
        SetProcessDPIAware();
        RECT r = GetAccurateRect(hWnd);
        int width = r.Right - r.Left;
        int height = r.Bottom - r.Top;
        if (width <= 0 || height <= 0) {
            throw new InvalidOperationException("Dimensoes invalidas da janela para captura.");
        }

        string method = "PrintWindow";
        using (var bmp = new Bitmap(width, height, PixelFormat.Format32bppArgb)) {
            bool ok = false;
            using (var gfx = Graphics.FromImage(bmp)) {
                IntPtr hdc = gfx.GetHdc();
                try {
                    ok = PrintWindow(hWnd, hdc, PW_RENDERFULLCONTENT);
                } finally {
                    gfx.ReleaseHdc(hdc);
                }
            }

            if (!ok) {
                method = "CopyFromScreen";
                using (var gfx = Graphics.FromImage(bmp)) {
                    gfx.CopyFromScreen(r.Left, r.Top, 0, 0, new Size(width, height), CopyPixelOperation.SourceCopy);
                }
            }

            bmp.Save(outputPath, ImageFormat.Png);
        }
        return method;
    }

    public static void LeftClickAt(int x, int y) {
        SetCursorPos(x, y);
        System.Threading.Thread.Sleep(60);
        mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, UIntPtr.Zero);
        System.Threading.Thread.Sleep(40);
        mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, UIntPtr.Zero);
    }
}
"@ -ReferencedAssemblies System.Drawing, System.Windows.Forms
}

function Get-TetWindow {
    return [TetWin32]::FindTetPlayerWindow($WindowTitle)
}

function Convert-WindowToObject($win) {
    if ($null -eq $win) {
        return [ordered]@{ found = $false; title = $WindowTitle }
    }
    return [ordered]@{
        found       = $true
        handle      = [int64]$win.Handle
        pid         = $win.ProcessId
        processName = $win.ProcessName
        title       = $win.Title
        left        = $win.Left
        top         = $win.Top
        width       = $win.Width
        height      = $win.Height
    }
}

switch ($Action) {
    "status" {
        $win = Get-TetWindow
        (Convert-WindowToObject $win) | ConvertTo-Json -Compress
    }

    "wait" {
        $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
        $win = $null
        while ((Get-Date) -lt $deadline) {
            $win = Get-TetWindow
            if ($null -ne $win) { break }
            Start-Sleep -Milliseconds 500
        }
        if ($null -eq $win) {
            Write-Error "Janela '$WindowTitle' nao encontrada apos ${TimeoutSeconds}s."
            exit 1
        }
        Start-Sleep -Milliseconds $DelayMs
        (Convert-WindowToObject (Get-TetWindow)) | ConvertTo-Json -Compress
    }

    "capture" {
        if ([string]::IsNullOrWhiteSpace($OutputPath)) {
            Write-Error "Informe -OutputPath para capturar o screenshot."
            exit 1
        }
        $win = Get-TetWindow
        if ($null -eq $win) {
            Write-Error "Janela '$WindowTitle' nao encontrada. Inicie o TetPlayer Desktop antes de capturar."
            exit 1
        }
        $dir = Split-Path -Parent $OutputPath
        if (-not [string]::IsNullOrWhiteSpace($dir) -and -not (Test-Path $dir)) {
            New-Item -ItemType Directory -Path $dir -Force | Out-Null
        }
        [TetWin32]::FocusWindow($win.Handle)
        Start-Sleep -Milliseconds 150
        $method = [TetWin32]::CaptureWindowToPng($win.Handle, $OutputPath)
        $res = Convert-WindowToObject (Get-TetWindow)
        $res["outputPath"] = $OutputPath
        $res["captureMethod"] = $method
        $res | ConvertTo-Json -Compress
    }

    "keys" {
        if ([string]::IsNullOrWhiteSpace($Keys)) {
            Write-Error "Informe -Keys para enviar atalhos de teclado."
            exit 1
        }
        $win = Get-TetWindow
        if ($null -eq $win) {
            Write-Error "Janela '$WindowTitle' nao encontrada."
            exit 1
        }
        [TetWin32]::FocusWindow($win.Handle)
        [System.Windows.Forms.SendKeys]::SendWait($Keys)
        Start-Sleep -Milliseconds $DelayMs
        [ordered]@{ ok = $true; action = "keys"; keys = $Keys } | ConvertTo-Json -Compress
    }

    "click" {
        $win = Get-TetWindow
        if ($null -eq $win) {
            Write-Error "Janela '$WindowTitle' nao encontrada."
            exit 1
        }
        [TetWin32]::FocusWindow($win.Handle)
        $win = Get-TetWindow
        $absX = [int]($win.Left + ($win.Width * $RelX))
        $absY = [int]($win.Top + ($win.Height * $RelY))
        [TetWin32]::LeftClickAt($absX, $absY)
        Start-Sleep -Milliseconds $DelayMs
        [ordered]@{ ok = $true; action = "click"; x = $absX; y = $absY } | ConvertTo-Json -Compress
    }

    "resize" {
        $win = Get-TetWindow
        if ($null -eq $win) {
            Write-Error "Janela '$WindowTitle' nao encontrada."
            exit 1
        }
        [TetWin32]::ShowWindow($win.Handle, [TetWin32]::SW_RESTORE) | Out-Null
        Start-Sleep -Milliseconds 150
        [TetWin32]::MoveWindow($win.Handle, 60, 40, $Width, $Height, $true) | Out-Null
        Start-Sleep -Milliseconds $DelayMs
        (Convert-WindowToObject (Get-TetWindow)) | ConvertTo-Json -Compress
    }

    "maximize" {
        $win = Get-TetWindow
        if ($null -eq $win) {
            Write-Error "Janela '$WindowTitle' nao encontrada."
            exit 1
        }
        [TetWin32]::FocusWindow($win.Handle)
        [TetWin32]::ShowWindow($win.Handle, [TetWin32]::SW_MAXIMIZE) | Out-Null
        Start-Sleep -Milliseconds $DelayMs
        (Convert-WindowToObject (Get-TetWindow)) | ConvertTo-Json -Compress
    }

    "restore" {
        $win = Get-TetWindow
        if ($null -eq $win) {
            Write-Error "Janela '$WindowTitle' nao encontrada."
            exit 1
        }
        [TetWin32]::ShowWindow($win.Handle, [TetWin32]::SW_RESTORE) | Out-Null
        Start-Sleep -Milliseconds $DelayMs
        (Convert-WindowToObject (Get-TetWindow)) | ConvertTo-Json -Compress
    }
}
