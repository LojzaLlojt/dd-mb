param([Parameter(Mandatory=$true)][string]$GrafikonDir)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$ids = @('5d2f0c7e-8a41-4b6e-9c3a-1f7e2b9d4a60', '8b3e6a14-2c5d-4f70-a1e9-6d4c0b7f9e25', 'c4a7d9e2-6b13-4e58-8f0a-3d2b1e5f7a96')
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
# The jar's version suffix may differ from the Grafikon release (e.g. Grafikon 5.3.1 may
# still ship grafikon-templates-5.3.0.jar), so match by prefix instead of a fixed version.
# Different distributions (Windows/Linux/Mac, different Grafikon versions) nest the jar at
# different depths under the install folder (e.g. lib/, runtime/lib/, Grafikon.app/Contents/...),
# so search recursively instead of assuming a fixed layout. If more than one match is found
# (e.g. a leftover copy from a previous install), prefer the shallowest path.
$jarFile = Get-ChildItem -Path $GrafikonDir -Recurse -Filter 'grafikon-templates-*.jar' -ErrorAction SilentlyContinue |
    Sort-Object { ($_.FullName -split '[\\/]').Count } |
    Select-Object -First 1
if (-not $jarFile) { throw "Could not find grafikon-templates-*.jar anywhere under $GrafikonDir" }
$jar = $jarFile.FullName
if (-not (Test-Path "$jar.orig")) { Copy-Item $jar "$jar.orig" }

$filesName = 'outputs/default/files'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$zip = [System.IO.Compression.ZipFile]::Open($jar, 'Update')
try {
    $fe = $zip.GetEntry($filesName)
    $sr = New-Object System.IO.StreamReader($fe.Open(), $utf8)
    $list = $sr.ReadToEnd(); $sr.Close()
    foreach ($id in $ids) {
        if ($list -notmatch [regex]::Escape($id)) {
            if (-not $list.EndsWith("`n")) { $list += "`n" }
            $list += "output_templates/$id.xml`n"
        }
        # template: always overwrite
        $entryName = "outputs/default/output_templates/$id.xml"
        $old = $zip.GetEntry($entryName)
        if ($old) { $old.Delete() }
        $ne = $zip.CreateEntry($entryName)
        $out = $ne.Open()
        $bytes = [System.IO.File]::ReadAllBytes((Join-Path $here "$id.xml"))
        $out.Write($bytes, 0, $bytes.Length); $out.Close()
    }
    $fe.Delete()
    $ne = $zip.CreateEntry($filesName)
    $sw = New-Object System.IO.StreamWriter($ne.Open(), $utf8)
    $sw.Write($list); $sw.Close()
} finally {
    $zip.Dispose()
}
Write-Host "Patched $jar (backup: $jar.orig)"
