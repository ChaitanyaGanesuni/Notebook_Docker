# Installs the finished installer on Windows, starts the app, presses the real shortcut over Notepad and
# uninstalls it again. The machine may have no microphone: then the app must say so in its widget.
param([Parameter(Mandatory)][string]$Installer, [string]$Shots = "shots")
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $Shots | Out-Null
$Shots = (Resolve-Path $Shots).Path
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Win {
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static string Title(IntPtr h) { var s = new StringBuilder(256); GetWindowText(h, s, 256); return s.ToString(); }
  public static IntPtr Find(uint pid, string title) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p == pid && Title(h) == title) found = h; return true; }, IntPtr.Zero);
    return found;
  }
  public static void Press(params byte[] keys) {
    foreach (var k in keys) keybd_event(k, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(60);
    Array.Reverse(keys);
    foreach (var k in keys) keybd_event(k, 0, 2, UIntPtr.Zero);
  }
}
"@
[Win]::SetProcessDPIAware() | Out-Null

function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save("$Shots\$name.png")
}
function Until($what, $seconds, [scriptblock]$ready) {
  $end = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $end) { $r = & $ready; if ($r) { Write-Host "  ok  $what"; return $r }; Start-Sleep -Milliseconds 250 }
  Shot "failed"
  if (Test-Path "$env:VOICEFLOW_DATA_DIR\logs") { Get-Content "$env:VOICEFLOW_DATA_DIR\logs\*" -Tail 40 }
  throw "Timed out: $what"
}

$env:VOICEFLOW_DATA_DIR = Join-Path $env:TEMP "voiceflow-smoke"
Remove-Item -Recurse -Force $env:VOICEFLOW_DATA_DIR -ErrorAction SilentlyContinue

Start-Process $Installer "/S" -Wait
$home_ = "$env:LOCALAPPDATA\VoiceFlow AI"
$exe = Until "the installer puts the app in place" 30 { Get-ChildItem $home_ -Filter *.exe -ErrorAction SilentlyContinue | Where-Object Name -ne "uninstall.exe" | Select-Object -First 1 }
Write-Host "      $($exe.FullName), $([math]::Round($exe.Length / 1MB)) MB"

# With a speech model in place, the shortcut goes on to the microphone.
$model = "$env:TEMP\voiceflow-speech\ggml-base.bin"
if (Test-Path $model) {
  New-Item -ItemType Directory -Force "$env:VOICEFLOW_DATA_DIR\models" | Out-Null
  Copy-Item $model "$env:VOICEFLOW_DATA_DIR\models\"
}

$app = Start-Process $exe.FullName -PassThru
$main = Until "the main window opens" 40 { $h = [Win]::Find($app.Id, "VoiceFlow AI"); if ($h -ne 0 -and [Win]::IsWindowVisible($h)) { $h } }
Start-Sleep 5
Shot "1-start"

# The widget stays away until the first steps in the app are done, so they are marked as done here.
Stop-Process -Id $app.Id
$app.WaitForExit()
@'
import sqlite3, sys, uuid
db = sqlite3.connect(sys.argv[1])
user = db.execute("SELECT id FROM users").fetchone()[0]
done = '{"onboarded": true}'
db.execute("INSERT OR REPLACE INTO user_settings VALUES (?, ?, ?, '2026-01-01', '2026-01-01')", (str(uuid.uuid4()), user, done))
db.commit()
'@ | python - "$env:VOICEFLOW_DATA_DIR\voiceflow.db"
if ($LASTEXITCODE) { throw "The settings could not be changed." }
$app = Start-Process $exe.FullName -PassThru
$main = Until "the app starts again" 40 { $h = [Win]::Find($app.Id, "VoiceFlow AI"); if ($h -ne 0 -and [Win]::IsWindowVisible($h)) { $h } }
Start-Sleep 4
Shot "2-ready"
$widget = Until "the widget is ready and hidden" 10 { $h = [Win]::Find($app.Id, "VoiceFlow AI widget"); if ($h -ne 0 -and -not [Win]::IsWindowVisible($h)) { $h } }

$pad = Start-Process notepad -PassThru
Until "Notepad is in front" 20 { [Win]::Title([Win]::GetForegroundWindow()) -match "Notepad" } | Out-Null
$front = [Win]::GetForegroundWindow()
[Win]::Press(0x11, 0x10, 0x20) # Ctrl+Shift+Space
Until "the shortcut works over Notepad and brings up the widget" 10 { [Win]::IsWindowVisible($widget) } | Out-Null
Start-Sleep 2
Shot "3-shortcut"
if ([Win]::GetForegroundWindow() -ne $front) { throw "The widget took the focus away from Notepad." }
Write-Host "  ok  Notepad keeps the focus"
if ($app.HasExited) { throw "The app stopped." }
[Win]::Press(0x1B)
Start-Sleep 1
[Win]::SetForegroundWindow($main) | Out-Null
Start-Sleep 1
Shot "4-after"

Stop-Process -Id $app.Id
Stop-Process -Name notepad -Force -ErrorAction SilentlyContinue
Start-Sleep 1
Start-Process "$home_\uninstall.exe" "/S" -Wait
Until "the uninstaller removes the app" 30 { -not (Test-Path $exe.FullName) } | Out-Null
Write-Host "All checks passed."
