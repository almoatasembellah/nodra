# Builds the Hostinger upload package for Nodra.
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File deploy\build-hostinger.ps1
# Output (in deploy\out):
#   nodra-hostinger.zip   -> the site: "nodra-app" (Laravel) + "nodra-web" (copy its CONTENTS into the subdomain folder)
#   nodra-data.sql        -> your current looks, products, colours, pages, settings and admin account
#   nodra-uploads.zip     -> the uploaded images (extract inside the subdomain folder)
#   .env.hostinger        -> production settings to fill in, then upload as nodra-app\.env
# Nothing in deploy\out may go to GitHub or be shared: it holds your data and the app key.

param([string]$LiveHost = 'nodra.multiversewebsite.com')   # the store address; other hosts redirect to it
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$out = Join-Path $PSScriptRoot 'out'
$stage = Join-Path $PSScriptRoot '_stage'
$mysqlBin = 'C:\xampp\mysql\bin'

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
# UTF-8 WITHOUT the BOM byte: a BOM at the top of .htaccess makes Apache answer 500
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Save($path, $text) { [IO.File]::WriteAllText($path, $text, $utf8) }

Step 'Building the React app'
npm --prefix (Join-Path $root 'frontend') run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }

Step 'Copying the Laravel app (no dev files, no secrets)'
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force $out, $stage | Out-Null
$app = Join-Path $stage 'nodra-app'
robocopy $backend $app /E /NFL /NDL /NJH /NJS /NP `
  /XD vendor node_modules tests .phpunit.cache .idea .fleet `
  /XF .env .env.backup .env.production phpunit.xml .phpunit.result.cache *.log .public_path | Out-Null
if ($LASTEXITCODE -ge 8) { throw 'Copy failed' }

# Local caches, sessions, logs and uploads never go to the server
foreach ($d in 'storage\framework\cache\data', 'storage\framework\sessions', 'storage\framework\views', 'storage\logs', 'public\uploads') {
  $p = Join-Path $app $d
  if (Test-Path $p) { Get-ChildItem $p -Force | Where-Object { $_.Name -ne '.gitignore' } | Remove-Item -Recurse -Force }
  else { New-Item -ItemType Directory -Force $p | Out-Null }
}
Get-ChildItem (Join-Path $app 'bootstrap\cache') -Filter *.php | Remove-Item -Force

Step 'Installing PHP packages for production (composer --no-dev)'
composer install --no-dev --optimize-autoloader --no-interaction --no-progress --working-dir $app
if ($LASTEXITCODE -ne 0) { throw 'composer install failed' }
Get-ChildItem (Join-Path $app 'bootstrap\cache') -Filter *.php | Remove-Item -Force

Step 'Splitting into nodra-app + nodra-web'
# Not called public_html on purpose: extracting it on the server must never overwrite the main site
$web = Join-Path $stage 'nodra-web'
Move-Item (Join-Path $app 'public') $web
New-Item -ItemType Directory -Force (Join-Path $app 'public') | Out-Null   # keeps php artisan happy
# Safety lock: if nodra-app ever lands inside a web folder, the browser still can't read .env or code
Save (Join-Path $app '.htaccess') "Require all denied`n"
# Force HTTPS + basic security headers on the live site only
$ht = [IO.File]::ReadAllText((Join-Path $web '.htaccess'))
$hostRx = [regex]::Escape($LiveHost)
$hostRule = @"
# ---- Only answer on the store address (the folder also sits inside the main domain)
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteCond %{HTTP_HOST} !^$hostRx`$ [NC]
    RewriteRule ^(.*)`$ https://$LiveHost/`$1 [R=301,L]
</IfModule>

"@
$extra = @'

# ---- Live site: always HTTPS, basic security headers
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteCond %{HTTPS} !=on
    RewriteCond %{HTTP:X-Forwarded-Proto} !=https
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
</IfModule>
<IfModule mod_headers.c>
    Header always set X-Content-Type-Options "nosniff"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
    Header always set X-Frame-Options "SAMEORIGIN"
</IfModule>
<FilesMatch "^\.">
    Require all denied
</FilesMatch>
'@
Save (Join-Path $web '.htaccess') ($hostRule + $extra.TrimStart() + "`n`n" + $ht)

Step 'Writing .env.hostinger (fill in the blanks, then upload it as nodra-app\.env)'
$key = (php (Join-Path $backend 'artisan') key:generate --show).Trim()
$envFile = @"
# Nodra on Hostinger. Fill the empty values (comments above each one say what goes there),
# then upload this file as nodra-app/.env . Lines starting with # are notes.
APP_NAME=Nodra
APP_ENV=production
APP_KEY=$key
APP_DEBUG=false
# Your store address with https, e.g. https://nodra.yourdomain.com
APP_URL=
# Same address again
FRONTEND_URL=
APP_TIMEZONE=Africa/Cairo
APP_LOCALE=ar
APP_FALLBACK_LOCALE=en

LOG_CHANNEL=daily
LOG_LEVEL=warning

# From hPanel > Databases > MySQL Databases (they start with u + numbers, e.g. u123456789_nodra)
DB_CONNECTION=mysql
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=
DB_USERNAME=
DB_PASSWORD=

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_DOMAIN=null
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax
# Your store address WITHOUT https, e.g. nodra.yourdomain.com
SANCTUM_STATEFUL_DOMAINS=

CACHE_STORE=database
QUEUE_CONNECTION=sync
FILESYSTEM_DISK=local

# Order emails. Create a mailbox in hPanel > Emails (e.g. orders@yourdomain.com) and put it + its password here.
# Until then keep MAIL_MAILER=log (emails are written to the log instead of sent).
MAIL_MAILER=log
MAIL_HOST=smtp.hostinger.com
MAIL_PORT=465
MAIL_SCHEME=smtps
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM_ADDRESS=no-reply@$LiveHost
MAIL_FROM_NAME=Nodra
# Where new-order alerts go (comma separated)
STORE_NOTIFY_EMAILS=

# Only used if you start with an EMPTY database and run "php artisan db:seed" over SSH
SUPER_ADMIN_NAME="Al-Mutasim Bellah"
SUPER_ADMIN_EMAIL=
SUPER_ADMIN_PASSWORD=

# Card / wallet payments through Paymob. Leave the keys empty = cash on delivery only.
PAYMOB_DRIVER=paymob
PAYMOB_SECRET_KEY=
PAYMOB_PUBLIC_KEY=
PAYMOB_HMAC_SECRET=
PAYMOB_CARD_INTEGRATION_ID=
PAYMOB_WALLET_INTEGRATION_ID=
PAYMENT_WINDOW_MINUTES=30
"@
Save (Join-Path $out '.env.hostinger') $envFile

Step 'Zipping the site'
$zip = Join-Path $out 'nodra-hostinger.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
Push-Location $stage
tar -a -c -f $zip nodra-app nodra-web
Pop-Location
if ($LASTEXITCODE -ne 0) { throw 'zip failed' }

Step 'Exporting your data (content yes; orders, sessions and logs no)'
$envLocal = Get-Content (Join-Path $backend '.env')
function EnvVal($k) { ($envLocal | Where-Object { $_ -match "^$k=" } | Select-Object -First 1) -replace "^$k=", '' -replace '^"|"$', '' }
$db = EnvVal 'DB_DATABASE'; $user = EnvVal 'DB_USERNAME'; $pass = EnvVal 'DB_PASSWORD'
$noData = 'cache', 'cache_locks', 'sessions', 'jobs', 'job_batches', 'failed_jobs', 'password_reset_tokens', 'personal_access_tokens',
          'orders', 'order_items', 'order_status_histories', 'payments', 'wishlists', 'reviews'
$common = @("-u$user", '--default-character-set=utf8mb4', '--no-tablespaces', '--skip-comments')
if ($pass) { $common += "-p$pass" }
$sql = Join-Path $out 'nodra-data.sql'
$ignore = $noData | ForEach-Object { "--ignore-table=$db.$_" }
# --result-file writes the bytes directly (piping through PowerShell would garble the Arabic text)
$part2 = "$sql.part2"
& "$mysqlBin\mysqldump.exe" @common @ignore "--result-file=$sql" $db
if ($LASTEXITCODE -ne 0) { throw 'mysqldump failed' }
& "$mysqlBin\mysqldump.exe" @common --no-data "--result-file=$part2" $db @noData
if ($LASTEXITCODE -ne 0) { throw 'mysqldump failed' }
[IO.File]::AppendAllText($sql, [IO.File]::ReadAllText($part2, $utf8), $utf8)
Remove-Item $part2

$up = Join-Path $out 'nodra-uploads.zip'
if (Test-Path $up) { Remove-Item $up -Force }
Push-Location (Join-Path $backend 'public')
tar -a -c -f $up uploads
Pop-Location

Remove-Item $stage -Recurse -Force
Step 'Done'
Get-ChildItem $out -Force | Select-Object Name, @{n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } } | Format-Table -AutoSize
