<#
.SYNOPSIS
    Crea un Issue de GitHub por cada historia de usuario de docs/historias-usuario/HU-*.md.

.DESCRIPTION
    Para que lo corra Sergio despues de autenticarse con `gh auth login`.
    - Crea la etiqueta `historia-usuario` si no existe.
    - Por cada archivo docs/historias-usuario/HU-*.md:
        * usa la primera linea (sin el `# ` inicial) como titulo del Issue;
        * usa el archivo completo como cuerpo del Issue;
        * le pone la etiqueta `historia-usuario`.
    - Con -ProjectNumber agrega cada Issue creado al GitHub Project indicado.
    - Con -DryRun no toca la red: solo muestra lo que haria.

    El script NO hace commit ni push y NO modifica las HU ni la plantilla.

.PARAMETER Repo
    Repositorio destino en formato owner/name. Por defecto sechaves/TransmiGraph.

.PARAMETER ProjectNumber
    Numero del GitHub Project (el que aparece en la URL .../projects/N) al que se
    agregaran los Issues creados. Opcional.

.PARAMETER DryRun
    Si se indica, no ejecuta ninguna llamada a GitHub: imprime las acciones.

.EXAMPLE
    # Ensayo sin tocar la red (recomendado la primera vez)
    .\scripts\crear-issues.ps1 -DryRun

.EXAMPLE
    # Crear los Issues de verdad
    .\scripts\crear-issues.ps1

.EXAMPLE
    # Crear los Issues y agregarlos al Project numero 3
    .\scripts\crear-issues.ps1 -ProjectNumber 3
#>
[CmdletBinding()]
param(
    [string]$Repo = 'sechaves/TransmiGraph',
    [int]$ProjectNumber = 0,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

# Las HU usan acentos y 'ñ'. Forzar UTF-8 en la consola para que los titulos
# lleguen bien a 'gh' y se vean bien en pantalla.
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
$OutputEncoding = [System.Text.Encoding]::UTF8

$Label = 'historia-usuario'

# Carpeta de las HU: relativa a la raiz del repo (un nivel arriba de scripts/).
$RepoRoot = Split-Path -Parent $PSScriptRoot
$HuDir = Join-Path $RepoRoot 'docs/historias-usuario'

function Test-Gh {
    $gh = Get-Command gh -ErrorAction SilentlyContinue
    if (-not $gh) {
        throw "No se encontro 'gh' (GitHub CLI). Instalalo desde https://cli.github.com/ y corre 'gh auth login'."
    }
}

if (-not (Test-Path -LiteralPath $HuDir)) {
    throw "No existe la carpeta de historias de usuario: $HuDir"
}

$huFiles = Get-ChildItem -LiteralPath $HuDir -Filter 'HU-*.md' -File | Sort-Object Name
if ($huFiles.Count -eq 0) {
    throw "No se encontro ningun archivo HU-*.md en $HuDir"
}

Write-Host "Repositorio : $Repo"
Write-Host "Carpeta HU  : $HuDir"
Write-Host "Archivos HU : $($huFiles.Count)"
if ($ProjectNumber -gt 0) { Write-Host "Project     : #$ProjectNumber" }
if ($DryRun) { Write-Host "Modo        : DRY-RUN (no se toca la red)" -ForegroundColor Yellow }
Write-Host ''

if (-not $DryRun) {
    Test-Gh
}

# --- Etiqueta historia-usuario ---------------------------------------------
if ($DryRun) {
    Write-Host "[dry-run] Verificaria/crearia la etiqueta '$Label' en $Repo"
} else {
    $labelExists = $false
    try {
        $existing = gh label list --repo $Repo --json name --jq '.[].name' 2>$null
        if ($existing -and ($existing -split "`n") -contains $Label) {
            $labelExists = $true
        }
    } catch {
        # Si la consulta falla seguimos e intentamos crear la etiqueta.
    }

    if ($labelExists) {
        Write-Host "Etiqueta '$Label' ya existe."
    } else {
        Write-Host "Creando etiqueta '$Label'..."
        gh label create $Label --repo $Repo --color '1D76DB' --description 'Historia de usuario del plan de TransmiGraph' | Out-Null
    }
}
Write-Host ''

# --- Un Issue por HU --------------------------------------------------------
$created = 0
foreach ($file in $huFiles) {
    $firstLine = (Get-Content -LiteralPath $file.FullName -TotalCount 1)
    if ($null -eq $firstLine) { $firstLine = '' }
    # Quitar el '# ' inicial (y espacios sobrantes) para obtener el titulo.
    $title = ($firstLine -replace '^\s*#+\s*', '').Trim()
    if ([string]::IsNullOrWhiteSpace($title)) {
        Write-Warning "El archivo $($file.Name) no tiene titulo en la primera linea; se omite."
        continue
    }

    if ($DryRun) {
        Write-Host "[dry-run] gh issue create --repo $Repo --label $Label"
        Write-Host "          --title  `"$title`""
        Write-Host "          --body-file `"$($file.FullName)`""
        if ($ProjectNumber -gt 0) {
            Write-Host "[dry-run] gh project item-add $ProjectNumber --owner <owner> --url <url-del-issue>"
        }
        $created++
        continue
    }

    Write-Host "Creando Issue: $title"
    $issueUrl = gh issue create --repo $Repo --title $title --body-file $file.FullName --label $Label
    $issueUrl = ($issueUrl | Select-Object -Last 1).Trim()
    Write-Host "  -> $issueUrl"
    $created++

    if ($ProjectNumber -gt 0 -and $issueUrl) {
        $owner = $Repo.Split('/')[0]
        Write-Host "  Agregando al Project #$ProjectNumber..."
        gh project item-add $ProjectNumber --owner $owner --url $issueUrl | Out-Null
    }
}

Write-Host ''
if ($DryRun) {
    Write-Host "DRY-RUN terminado: se crearian $created Issues. Vuelve a correr sin -DryRun para hacerlo de verdad." -ForegroundColor Yellow
} else {
    Write-Host "Listo: $created Issues creados en $Repo." -ForegroundColor Green
}
