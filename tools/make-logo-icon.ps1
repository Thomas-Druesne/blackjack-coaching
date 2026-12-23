# Génère assets/logo.ico (256..16 px) et assets/logo.png depuis assets/logo.webp
# Lancer : powershell -ExecutionPolicy Bypass -File tools\make-logo-icon.ps1
Add-Type -AssemblyName PresentationCore, WindowsBase
$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root 'assets\logo.webp'

$stream = [System.IO.File]::OpenRead($src)
$img = [System.Windows.Media.Imaging.BitmapDecoder]::Create($stream, 'None', 'OnLoad').Frames[0]
$stream.Close()

# Logo sur fond transparent : on le centre tel quel dans un carré transparent.
$crop = $img; $ratio = $img.PixelHeight / $img.PixelWidth

function Render-Square([int]$size) {
  $w = $size; $h = [math]::Round($size * $ratio)
  $dv = New-Object System.Windows.Media.DrawingVisual
  $dc = $dv.RenderOpen()
  [System.Windows.Media.RenderOptions]::SetBitmapScalingMode($dv, 'HighQuality')
  $dc.DrawImage($crop, (New-Object System.Windows.Rect(0, (($size - $h) / 2), $w, $h)))
  $dc.Close()
  $rtb = New-Object System.Windows.Media.Imaging.RenderTargetBitmap($size, $size, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
  $rtb.Render($dv)
  $enc = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
  $enc.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($rtb))
  $ms = New-Object System.IO.MemoryStream
  $enc.Save($ms)
  return ,$ms.ToArray()
}

$sizes = 256, 128, 64, 48, 32, 16
$pngs = $sizes | ForEach-Object { ,(Render-Square $_) }
[System.IO.File]::WriteAllBytes((Join-Path $root 'assets\logo.png'), $pngs[0])

# ICO = en-tête + une entrée par taille, chaque image stockée en PNG
$out = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($out)
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $s = $sizes[$i]; $b = if ($s -ge 256) { 0 } else { $s }
  $bw.Write([byte]$b); $bw.Write([byte]$b); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32)
  $bw.Write([uint32]$pngs[$i].Length); $bw.Write([uint32]$offset)
  $offset += $pngs[$i].Length
}
foreach ($p in $pngs) { $bw.Write($p) }
$bw.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $root 'assets\logo.ico'), $out.ToArray())
"logo.ico + logo.png OK"
