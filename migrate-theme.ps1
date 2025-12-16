# Script PowerShell pour mettre à jour tous les écrans avec useTheme
$screens = @(
    "src\screens\HomeScreen.tsx",
    "src\screens\TasksScreen.tsx",
    "src\screens\HabitsScreen.tsx",
    "src\screens\FocusScreen.tsx",
    "src\screens\NotesScreen.tsx",
    "src\screens\SettingsScreen.tsx",
    "src\screens\ShoppingListDetailsScreen.tsx",
    "src\screens\HabitDetailsScreen.tsx",
    "src\screens\NewTaskScreen.tsx",
    "src\screens\NewHabitScreen.tsx",
    "src\screens\LoginScreen.tsx"
)

foreach ($screen in $screens) {
    $fullPath = "C:\Users\weshore\Desktop\MyHabitsandTasks\$screen"
    
    if (Test-Path $fullPath) {
        Write-Host "Processing $screen..." -ForegroundColor Cyan
        
        $content = Get-Content $fullPath -Raw
        
        # Vérifier si useTheme est déjà importé
        if ($content -notmatch "import.*useTheme") {
            # Ajouter l'import useTheme après useTranslation
            $content = $content -replace "(import.*useTranslation.*from.*'\.\.\/i18n';)", "`$1`nimport { useTheme } from '../contexts/ThemeContext';"
            
            # Ajouter le hook dans le component
            $content = $content -replace "(const \{ t[^\}]*\} = useTranslation\(\);)", "`$1`n  const { theme } = useTheme();"
            
            Write-Host "  ✓ Added useTheme import and hook" -ForegroundColor Green
        }
        
        # Remplacer colors. par theme. (sauf dans les imports et les constantes)
        $lines = $content -split "`n"
        $updatedLines = @()
        $inStyles = $false
        
        foreach ($line in $lines) {
            if ($line -match "^const styles = StyleSheet\.create") {
                $inStyles = $true
            }
            
            if ($inStyles -and $line -match "colors\.") {
                $line = $line -replace "colors\.", "theme."
            }
            
            if ($line -match "placeholderTextColor=\{colors\.") {
                $line = $line -replace "placeholderTextColor=\{colors\.", "placeholderTextColor={theme."
            }
            
            if ($line -match "color=\{colors\.") {
                $line = $line -replace "color=\{colors\.", "color={theme."
            }
            
            $updatedLines += $line
        }
        
        $content = $updatedLines -join "`n"
        
        Set-Content $fullPath $content -NoNewline
        Write-Host "  ✓ Updated to use theme" -ForegroundColor Green
    } else {
        Write-Host "  ✗ File not found: $screen" -ForegroundColor Red
    }
}

Write-Host "`n✓ Migration complete!" -ForegroundColor Green
