param(
  [Parameter(Mandatory=$true)][string]$SourceCsv,
  [Parameter(Mandatory=$true)][string]$Report
)
$ErrorActionPreference = 'Stop'
$origin = 'https://tecpoint.ws'
$rows = @(Import-Csv -LiteralPath $SourceCsv)
$inventory = (Get-Content src/data/current-catalog-w50.json -Raw | ConvertFrom-Json -AsHashtable).records
$stock = @{}
foreach ($item in $inventory) { $stock[$item.sku] = $item.stock }
$observed = @{}
for ($i = 0; $i -lt $rows.Count; $i += 50) {
  $end = [Math]::Min($i + 49, $rows.Count - 1)
  $request = @{items = @($rows[$i..$end] | ForEach-Object { @{sku=$_.SKU; quantity=1} })} | ConvertTo-Json -Depth 4 -Compress
  $result = Invoke-RestMethod "$origin/api/retail-quote" -Method POST -ContentType 'application/json' -Body $request -TimeoutSec 35
  foreach ($item in $result.items) { $observed[$item.sku] = $item.available }
}
$published = @{}
foreach ($file in Get-ChildItem public/images/products/retail-audit-09dic -Filter '*.png') {
  $sku = $file.BaseName
  $expected = "/images/products/retail-audit-09dic/$sku.png"
  $query = [uri]::EscapeDataString($sku)
  $response = Invoke-WebRequest "$origin/shop?search=$query" -TimeoutSec 20
  $data = [regex]::Match($response.Content, '<script id="__NEXT_DATA__" type="application/json">([sS]*?)</script>')
  $products = ($data.Groups[1].Value | ConvertFrom-Json -AsHashtable)['props']['pageProps']['products']
  $actual = $products | Where-Object { $_['sku'] -eq $sku } | Select-Object -First 1
  if ($actual -and $actual['imagenes'] -and $actual['imagenes']['imagen_01'] -and $actual['imagenes']['imagen_01']['img'] -eq $expected) {
    $imageResponse = Invoke-WebRequest "$origin$expected" -TimeoutSec 20
    if ($imageResponse.StatusCode -eq 200) { $published[$sku] = $origin + $expected }
  }
}
$queue = @($rows | ForEach-Object {
  $sku = $_.SKU
  [pscustomobject]@{
    sku = $sku; activoAlVerificar = $observed[$sku]; cantidadInventarioWeb = $stock[$sku]
    estado = if ($published.ContainsKey($sku)) { 'foto publicada y verificada en tarjeta' } else { 'pendiente de foto limpia y variante confirmada' }
    imagen = $published[$sku]
  }
} | Sort-Object @{Expression='activoAlVerificar';Descending=$true}, @{Expression='cantidadInventarioWeb';Descending=$true}, sku)
$result = @{
  verificado = (Get-Date -Format o); filasCsv = $rows.Count
  disponiblesCsv = @($rows | Where-Object 'Disponibilidad web' -eq 'Disponible').Count
  disponiblesAlVerificar = @($queue | Where-Object activoAlVerificar -eq $true).Count
  fotosVerificadas = $published
  pendientesCsv = @($queue | Where-Object { -not $_.imagen }).Count
  fichas = $queue
}
$result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $Report -Encoding utf8
[pscustomobject]@{
  filasCsv=$result.filasCsv; disponiblesAlVerificar=$result.disponiblesAlVerificar
  pngVistos=$published.Count; pendientesCsv=$result.pendientesCsv
} | ConvertTo-Json -Compress
