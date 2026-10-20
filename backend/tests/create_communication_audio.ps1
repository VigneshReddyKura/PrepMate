# Synthetic, locally generated speech. No microphone or external TTS service.
$fixtureRoot = Join-Path $PSScriptRoot '../.test-audio'
New-Item -ItemType Directory -Path $fixtureRoot -Force | Out-Null
Add-Type -AssemblyName System.Speech
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$samples = @{
  first = 'I built a study planner as a college project. It lets students write down their assignments and see what they need to do. I worked on the pages and the database. It was a useful experience because I learned how the different parts connect. We had some problems with the design at first. We changed a few things and it worked better. I would like to improve it more in the future.'
  improved = 'I built a study planner to help classmates stop missing assignment deadlines. The main idea is simple: put every deadline in one place and turn it into a weekly plan. A student adds an assignment, chooses its deadline, and breaks it into smaller tasks. I built the interface and connected it to a database that keeps each student''s tasks separate. The hardest decision was how much detail to show. Our first screen displayed every task at once, and students found it confusing. We tested it with five classmates, then changed the home screen to show only the next three tasks. All five could find their next task without help in the second test. I learned that a useful project solves a specific problem and improves through user feedback. Next, I would add reminders and test whether they help students meet deadlines.'
  unrelated = 'My favourite place to visit is a quiet beach near my hometown. In the morning the weather is cool and the waves are gentle. I like walking along the shore and watching fishing boats return. There is a small cafe where my family usually has breakfast. I recommend going early because it becomes crowded later. For me it is a good place to relax after a busy week and spend time with people I care about.'
}
try {
  foreach ($sample in $samples.GetEnumerator()) {
    $speaker.SetOutputToWaveFile((Join-Path (Resolve-Path $fixtureRoot).Path ($sample.Key + '.wav')))
    $speaker.Speak($sample.Value)
    $speaker.SetOutputToNull()
  }
} finally { $speaker.Dispose() }
Write-Output 'Created first, improved and unrelated synthetic speech fixtures.'
