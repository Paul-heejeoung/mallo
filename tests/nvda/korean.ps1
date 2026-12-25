# 한국말 목소리(혜미)와 한글 입력기를 깔고, 마이크 자리에 넣을 음성을 만든다. 7분쯤 걸린다.
param([string]$Say = '지금 몇 시야', [string]$Out = 'ask.wav')
$ErrorActionPreference = 'Stop'
foreach ($n in 'Basic', 'TextToSpeech') { $t = Get-Date; powershell -NoProfile -Command "Add-WindowsCapability -Online -Name 'Language.$n~~~ko-KR~0.0.1.0' | Out-Null"; "$n $([int]((Get-Date) - $t).TotalSeconds)초" }
powershell -NoProfile -Command "`$l = New-WinUserLanguageList ko-KR; `$l.Add('en-US'); Set-WinUserLanguageList `$l -Force; Get-WinUserLanguageList | ForEach-Object { `$_.LanguageTag + ' ' + (`$_.InputMethodTips -join ' ') }"
Add-Type -AssemblyName System.Speech
$s = [System.Speech.Synthesis.SpeechSynthesizer]::new(); $s.GetInstalledVoices() | ForEach-Object { "$($_.VoiceInfo.Name) $($_.VoiceInfo.Culture)" }
$s.SelectVoice(($s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'ko-KR' })[0].VoiceInfo.Name)
$f = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000, 'Sixteen', 'Mono')
function made($text, $file, $before = 0, $after = 0) {
  $s.SetOutputToWaveFile($file, $f); $b = [System.Speech.Synthesis.PromptBuilder]::new([cultureinfo]'ko-KR')
  if ($before) { $b.AppendBreak([timespan]::FromMilliseconds($before)) }; $b.AppendText($text); if ($after) { $b.AppendBreak([timespan]::FromMilliseconds($after)) }
  $s.Speak($b); $s.SetOutputToNull(); ((Get-Item $file).Length - 44) / 32000
}
"마이크 자리에 넣을 말 $(made $Say "$pwd\$Out" 900 3000)초"
# 보통 빠르기로 읽을 때 걸리는 시간. 시험용 귀(MALLO_EAR_MS)가 맞는지 견준다
foreach ($t in '지금은 오후 세 시 이십 분이에요.', '지금 수원 기온은 영하 2도, 맑음이에요. 많이 추우니 따뜻하게 입으세요. 자세한 내용이 1개 이어져요.', '안녕하세요, 저는 말로예요. 하고 싶은 일을 말이나 글로 부탁하시면 제가 대신 하고, 여기에 답을 남겨요. 답이 오면 화면 낭독기가 바로 읽어요.') { $d = made $t "$pwd\len.wav"; "$($t.Length)글자 $([math]::Round($d, 2))초, 한 글자 $([int]($d * 1000 / $t.Length))밀리초" }
