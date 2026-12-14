# Executa consultas no banco temporario sem expor a senha (DPAPI -> PGPASS -> python scripts/dbq.py).
$ErrorActionPreference = 'Stop'
$file = Join-Path $env:LOCALAPPDATA 'SeekerAI\contingencia\enhnlektomuoumozjsfp.pgpassword.dpapi'
$sec = ConvertTo-SecureString (Get-Content -LiteralPath $file -Raw)
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try { $env:PGPASS = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) } finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
python scripts/dbq.py @args
