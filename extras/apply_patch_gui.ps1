# GUI wrapper around apply_patch.ps1's logic for Windows users who are not comfortable
# passing a command-line path argument. Lets the user pick the Grafikon folder with a
# standard folder-browser dialog and click a button to apply the patch.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$ErrorActionPreference = 'Stop'
$ids = @('5d2f0c7e-8a41-4b6e-9c3a-1f7e2b9d4a60', '8b3e6a14-2c5d-4f70-a1e9-6d4c0b7f9e25', 'c4a7d9e2-6b13-4e58-8f0a-3d2b1e5f7a96')
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Invoke-GrafikonPatch([string]$GrafikonDir) {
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
    return $jar
}

# --- GUI ---
$form = New-Object System.Windows.Forms.Form
$form.Text = 'DD-MB — Apply Grafikon Patch'
$form.Size = New-Object System.Drawing.Size(560, 180)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false

$label = New-Object System.Windows.Forms.Label
$label.Text = 'Grafikon installation folder (e.g. C:\Program Files\grafikon-5.3.1):'
$label.AutoSize = $true
$label.Location = New-Object System.Drawing.Point(12, 15)
$form.Controls.Add($label)

$textBox = New-Object System.Windows.Forms.TextBox
$textBox.Location = New-Object System.Drawing.Point(12, 40)
$textBox.Size = New-Object System.Drawing.Size(420, 24)
$form.Controls.Add($textBox)

$browseButton = New-Object System.Windows.Forms.Button
$browseButton.Text = 'Browse...'
$browseButton.Location = New-Object System.Drawing.Point(440, 38)
$browseButton.Size = New-Object System.Drawing.Size(90, 26)
$form.Controls.Add($browseButton)

$browseButton.Add_Click({
    $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
    $dialog.Description = 'Select the Grafikon installation folder'
    if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
        $textBox.Text = $dialog.SelectedPath
    }
})

$applyButton = New-Object System.Windows.Forms.Button
$applyButton.Text = 'Apply Patch'
$applyButton.Location = New-Object System.Drawing.Point(12, 85)
$applyButton.Size = New-Object System.Drawing.Size(120, 32)
$form.Controls.Add($applyButton)

$statusLabel = New-Object System.Windows.Forms.Label
$statusLabel.Location = New-Object System.Drawing.Point(144, 90)
$statusLabel.Size = New-Object System.Drawing.Size(390, 50)
$form.Controls.Add($statusLabel)

$applyButton.Add_Click({
    $dir = $textBox.Text.Trim()
    if (-not $dir) {
        [System.Windows.Forms.MessageBox]::Show('Please select the Grafikon folder first.', 'DD-MB', 'OK', 'Warning') | Out-Null
        return
    }
    if (-not (Test-Path $dir)) {
        [System.Windows.Forms.MessageBox]::Show("Folder not found: $dir", 'DD-MB', 'OK', 'Error') | Out-Null
        return
    }
    $applyButton.Enabled = $false
    $statusLabel.Text = 'Applying patch...'
    $form.Refresh()
    try {
        $jar = Invoke-GrafikonPatch -GrafikonDir $dir
        $statusLabel.Text = 'Done.'
        [System.Windows.Forms.MessageBox]::Show("Patched successfully:`n$jar`n`nBackup saved as:`n$jar.orig", 'DD-MB', 'OK', 'Information') | Out-Null
    } catch {
        $statusLabel.Text = 'Failed.'
        [System.Windows.Forms.MessageBox]::Show("Error: $($_.Exception.Message)", 'DD-MB', 'OK', 'Error') | Out-Null
    } finally {
        $applyButton.Enabled = $true
    }
})

[void]$form.ShowDialog()
