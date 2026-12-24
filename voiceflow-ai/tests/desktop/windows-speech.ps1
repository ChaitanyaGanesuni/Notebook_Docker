# Lets Windows speak a sentence and transcribes it with the app's own engine, on the device.
$ErrorActionPreference = "Stop"
$dir = Join-Path $env:TEMP "voiceflow-speech"
New-Item -ItemType Directory -Force $dir | Out-Null
$model = "$dir\ggml-base.bin"
curl.exe -sSfL --retry 3 -o $model https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin
if ($LASTEXITCODE) { throw "The model could not be downloaded." }

Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SetOutputToWaveFile("$dir\speech.wav")
$voice.Speak("Please send the quarterly report to the whole team before Friday morning.")
$voice.Dispose()

# With the same settings as the app itself, so that this is the engine in the installer and not a second copy.
$out = (cargo run -q --release -p voiceflow-desktop --features tauri/custom-protocol --example dictate -- --model $model --file "$dir\speech.wav" --mode clean) -join "`n"
if ($LASTEXITCODE) { throw "Transcription failed." }
Write-Host $out
foreach ($word in "quarterly report", "team", "Friday") {
  if ($out -notmatch $word) { throw "'$word' is missing." }
}
Write-Host "  ok  speech is transcribed on Windows"
$ms = [int][regex]::Match($out, "audio, (\d+) ms").Groups[1].Value
if ($ms -gt 15000) { throw "It took $ms ms. whisper.cpp was probably compiled without optimisation." }
Write-Host "  ok  it took $ms ms"
