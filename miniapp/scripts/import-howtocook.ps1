param([Parameter(Mandatory)][string]$Archive)

$ErrorActionPreference = 'Stop'
$target = Join-Path $PSScriptRoot '../src/data'
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Archive).Path)

function Read-ZipEntry($entry) {
  $reader = [IO.StreamReader]::new($entry.Open())
  try { $reader.ReadToEnd() } finally { $reader.Dispose() }
}

function Read-Section($markdown, $heading) {
  $pattern = '(?ms)^## ' + [regex]::Escape($heading) + '\s*\r?\n(.*?)(?=^## |\z)'
  $text = [regex]::Match($markdown, $pattern).Groups[1].Value
  ($text -replace '!\[[^\]]*\]\([^\r\n]*?\)', '' `
    -replace '\[([^\]]+)\]\([^\r\n]*?\)', '$1' `
    -replace '(?m)^#{3,6} ', '' `
    -replace '`|\*\*', '' `
    -replace '\r\n', "`n" `
    -replace '\n{3,}', "`n`n").Trim()
}

try {
  $commit = $zip.Comment.Trim()
  if ($commit -notmatch '^[a-f0-9]{40}$') { throw 'Expected a GitHub source ZIP with a commit ID.' }
  $license = Read-ZipEntry ($zip.Entries | Where-Object FullName -Match '^[^/]+/LICENSE$' | Select-Object -First 1)
  if ($license -notmatch 'free and unencumbered software released into the public domain') {
    throw 'The archive does not contain the expected Unlicense text.'
  }
  $recipes = foreach ($entry in ($zip.Entries | Where-Object FullName -Match '^[^/]+/dishes/.+\.md$' | Sort-Object FullName -CaseSensitive)) {
    $markdown = Read-ZipEntry $entry
    $path = $entry.FullName.Substring($entry.FullName.IndexOf('/') + 1)
    $name = [regex]::Match($markdown, '(?m)^# ([^\r\n]+)').Groups[1].Value.Trim() -replace '的做法$', ''
    $ingredients = Read-Section $markdown '必备原料和工具'
    $amounts = Read-Section $markdown '计算'
    $steps = Read-Section $markdown '操作'
    if (!$name -or !$ingredients -or !$steps) { throw "Incomplete recipe: $path" }
    $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($path))).ToLowerInvariant()
    $notes = Read-Section $markdown '附加内容'
    [ordered]@{ id = "htc-$($hash.Substring(0, 16))"; name = $name; path = $path; ingredients = $ingredients; amounts = $amounts; steps = $steps; notes = $notes }
  }
  if (!$recipes.Count) { throw 'No recipes found.' }
  $records = $recipes | ForEach-Object { '    ' + ($_ | ConvertTo-Json -Depth 4 -Compress) }
  @("{`n  `"commit`": `"$commit`",`n  `"recipes`": [", ($records -join ",`n"), "  ]`n}") |
    Set-Content -LiteralPath (Join-Path $target 'howtocook.json') -Encoding utf8NoBOM
  $license.TrimEnd() | Set-Content -LiteralPath (Join-Path $target 'howtocook-LICENSE.txt') -Encoding utf8NoBOM
  Write-Output "Imported $($recipes.Count) recipes from $commit."
} finally {
  $zip.Dispose()
}
