Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$payload = [Console]::In.ReadToEnd()
if ([string]::IsNullOrWhiteSpace($payload)) {
    exit 0
}

# PowerShell otherwise decodes Nerd Font and gauge glyphs through the legacy
# Windows code page, which makes width calculations count each UTF-8 byte.
$utf8 = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = $utf8
$OutputEncoding = $utf8

$ohMyPosh = Join-Path $env:LOCALAPPDATA 'Programs\oh-my-posh\bin\oh-my-posh.exe'
$config = Join-Path $HOME '.claude\claude-teal.omp.json'

if (-not (Test-Path -LiteralPath $ohMyPosh -PathType Leaf) -or
    -not (Test-Path -LiteralPath $config -PathType Leaf)) {
    exit 0
}

# Render the left and right sections as two unpadded lines. We combine them
# ourselves because Oh My Posh reads the Windows console buffer width, while
# Claude Code provides the live content width through COLUMNS.
$rendered = @($payload | & $ohMyPosh claude --config $config)
if ($LASTEXITCODE -ne 0 -or $rendered.Count -eq 0) {
    exit 0
}

$left = [string]$rendered[0]
$right = if ($rendered.Count -gt 1) { [string]$rendered[1] } else { '' }
$left = $left.TrimEnd()
$right = $right.TrimEnd()

function Get-VisibleLength {
    param([AllowEmptyString()][string]$Text)

    if ([string]::IsNullOrEmpty($Text)) {
        return 0
    }

    # Strip ANSI CSI styling and OSC hyperlinks without counting their bytes as
    # visible cells. A small parser is more reliable than regex escaping here.
    $plain = [System.Text.StringBuilder]::new()
    $index = 0
    while ($index -lt $Text.Length) {
        if ([int]$Text[$index] -ne 27) {
            [void]$plain.Append($Text[$index])
            $index++
            continue
        }

        $index++
        if ($index -ge $Text.Length) {
            break
        }

        $kind = $Text[$index]
        if ($kind -eq '[') {
            $index++
            while ($index -lt $Text.Length) {
                $code = [int]$Text[$index]
                $index++
                if ($code -ge 64 -and $code -le 126) {
                    break
                }
            }
            continue
        }

        if ($kind -eq ']') {
            $index++
            while ($index -lt $Text.Length) {
                if ([int]$Text[$index] -eq 7) {
                    $index++
                    break
                }
                if ([int]$Text[$index] -eq 27 -and
                    $index + 1 -lt $Text.Length -and $Text[$index + 1] -eq '\\') {
                    $index += 2
                    break
                }
                $index++
            }
            continue
        }

        $index++
    }

    return [System.Globalization.StringInfo]::ParseCombiningCharacters($plain.ToString()).Count
}

$columns = 0
$parsedColumns = [int]::TryParse($env:COLUMNS, [ref]$columns)
if (-not $parsedColumns -or $columns -lt 40) {
    try {
        $columns = [Console]::WindowWidth
    } catch {
        $columns = 120
    }
}

# Claude Code applies its own small horizontal inset around status-line output.
$usableWidth = [Math]::Max(20, $columns - 4)
$leftWidth = Get-VisibleLength $left
$rightWidth = Get-VisibleLength $right
$gap = [Math]::Max(1, $usableWidth - $leftWidth - $rightWidth)

[Console]::Out.Write($left + (' ' * $gap) + $right)
