# Windows PowerShell: guardar a senha do pooler temporario com DPAPI (usuario atual).
param([switch]$Atualizar)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'SeekerAI\contingencia'
$file = Join-Path $dir 'enhnlektomuoumozjsfp.pgpassword.dpapi'
if ((Test-Path -LiteralPath $file) -and !$Atualizar) {
    throw 'Ja existe uma credencial local. Apos trocar a senha no Supabase, use -Atualizar para guardar a nova.'
}
$secret = Read-Host 'Senha do BANCO do projeto temporario enhnlektomuoumozjsfp' -AsSecureString
try {
    if (!$secret -or $secret.Length -eq 0) { throw 'Senha vazia: nada foi salvo.' }
    $encrypted = ConvertFrom-SecureString -SecureString $secret
    [void][System.IO.Directory]::CreateDirectory($dir)
    $tmp = Join-Path $dir ([guid]::NewGuid().ToString() + '.tmp')
    $stream = [System.IO.File]::Open($tmp, 'CreateNew', 'Write', 'None')
    try {
        try {
            $bytes = [System.Text.Encoding]::ASCII.GetBytes($encrypted)
            $stream.Write($bytes, 0, $bytes.Length)
        } finally { $stream.Dispose() }
        if ($Atualizar -and [System.IO.File]::Exists($file)) {
            [System.IO.File]::Replace($tmp, $file, [System.Management.Automation.Language.NullString]::Value)
        } else {
            [System.IO.File]::Move($tmp, $file)
        }
    } finally { if ([System.IO.File]::Exists($tmp)) { [System.IO.File]::Delete($tmp) } }
    Write-Host 'Credencial guardada para o usuario Windows atual. Nenhuma conexao remota foi feita.'
} finally { if ($secret) { $secret.Dispose() } }
