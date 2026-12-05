Add-Type -AssemblyName System.Drawing

function New-CisIcon {
  param([int]$Size, [string]$Path, [bool]$FullBleed = $false)
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

  $blue = [System.Drawing.ColorTranslator]::FromHtml("#2563EB")
  $white = [System.Drawing.Color]::White
  $g.Clear([System.Drawing.Color]::Transparent)

  $radius = if ($FullBleed) { 0 } else { [int]($Size * 0.22) }
  $fondo = New-Object System.Drawing.SolidBrush($blue)
  if ($radius -gt 0) {
    $d = $radius * 2
    $ruta = New-Object System.Drawing.Drawing2D.GraphicsPath
    $ruta.AddArc(0, 0, $d, $d, 180, 90)
    $ruta.AddArc($Size - $d, 0, $d, $d, 270, 90)
    $ruta.AddArc($Size - $d, $Size - $d, $d, $d, 0, 90)
    $ruta.AddArc(0, $Size - $d, $d, $d, 90, 90)
    $ruta.CloseFigure()
    $g.FillPath($fondo, $ruta)
    $ruta.Dispose()
  } else {
    $g.FillRectangle($fondo, 0, 0, $Size, $Size)
  }

  $factorW = 0.60
  $factorH = 0.66
  if ($FullBleed) { $factorW = 0.46; $factorH = 0.52 }

  $cx = $Size / 2.0
  $cy = $Size / 2.0
  $w = $Size * $factorW
  $h = $Size * $factorH
  $top = $cy - $h / 2.0
  $left = $cx - $w / 2.0
  $grosor = [Math]::Max(2.0, $Size * 0.042)

  $escudo = New-Object System.Drawing.Drawing2D.GraphicsPath
  $escudo.AddLine([single]$left, [single]($top + $h * 0.14), [single]($left + $w * 0.20), [single]($top + $h * 0.09))
  $escudo.AddLine([single]($left + $w * 0.20), [single]($top + $h * 0.09), [single]$cx, [single]$top)
  $escudo.AddLine([single]$cx, [single]$top, [single]($left + $w * 0.80), [single]($top + $h * 0.09))
  $escudo.AddLine([single]($left + $w * 0.80), [single]($top + $h * 0.09), [single]($left + $w), [single]($top + $h * 0.14))
  $escudo.AddLine([single]($left + $w), [single]($top + $h * 0.14), [single]($left + $w), [single]($top + $h * 0.52))
  $escudo.AddLine([single]($left + $w), [single]($top + $h * 0.52), [single]$cx, [single]($top + $h))
  $escudo.AddLine([single]$cx, [single]($top + $h), [single]$left, [single]($top + $h * 0.52))
  $escudo.AddLine([single]$left, [single]($top + $h * 0.52), [single]$left, [single]($top + $h * 0.14))
  $escudo.CloseFigure()

  $pluma = New-Object System.Drawing.Pen($white, $grosor)
  $pluma.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawPath($pluma, $escudo)

  $check = New-Object System.Drawing.Drawing2D.GraphicsPath
  $check.AddLine([single]($left + $w * 0.27), [single]($top + $h * 0.54), [single]($left + $w * 0.44), [single]($top + $h * 0.70))
  $check.AddLine([single]($left + $w * 0.44), [single]($top + $h * 0.70), [single]($left + $w * 0.75), [single]($top + $h * 0.35))
  $plumaCheck = New-Object System.Drawing.Pen($white, $grosor)
  $plumaCheck.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $plumaCheck.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $plumaCheck.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawPath($plumaCheck, $check)

  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $pluma.Dispose(); $plumaCheck.Dispose(); $escudo.Dispose(); $check.Dispose(); $fondo.Dispose(); $g.Dispose(); $bmp.Dispose()
}

$base = "C:\egan_projects\audiCIS\public\icons"
New-CisIcon -Size 180 -Path "$base\icon-180.png"
New-CisIcon -Size 192 -Path "$base\icon-192.png"
New-CisIcon -Size 512 -Path "$base\icon-512.png"
New-CisIcon -Size 512 -Path "$base\icon-maskable-512.png" -FullBleed $true
Write-Output "Iconos generados"
