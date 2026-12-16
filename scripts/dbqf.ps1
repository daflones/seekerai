# Igual ao dbq.ps1, mas le o SQL de arquivos (separador ;;) para nao sofrer quoting do PowerShell.
$ErrorActionPreference = 'Stop'
$file = Join-Path $env:LOCALAPPDATA 'SeekerAI\contingencia\enhnlektomuoumozjsfp.pgpassword.dpapi'
$sec = ConvertTo-SecureString (Get-Content -LiteralPath $file -Raw)
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try { $env:PGPASS = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) } finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
python scripts/dbqf.py @args
