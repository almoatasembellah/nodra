<div align="center">

# NODRA

**نُدرة · An Arabic-first womenswear store built around one page: a 3D runway of complete looks.**

[**Live site → nodra.multiversewebsite.com**](https://nodra.multiversewebsite.com)

![Laravel](https://img.shields.io/badge/Laravel-12-FF2D20?logo=laravel&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-7952B3?logo=bootstrap&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-MariaDB-4479A1?logo=mysql&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-3-88CE02?logo=greensock&logoColor=black)

![Nodra looks runway](assets/nodra-looks.jpg)

</div>

## What it is

Nodra skips the usual catalog grid. Shoppers land on a **runway**: full-length models stand on a turning 3D ring, and each look lists the pieces it is made of. Tap a model and she steps forward with numbered pins on every piece. Pick sizes, then add one piece or the **whole look** to the bag, with a discount when the complete look is bought.

## Features

**Store**
- 3D looks runway: drag, swipe, arrow keys, autoplay with progress bar; a diagonal queue on phones
- Arabic (RTL, fully mirrored) and English, with a language switch
- Numbered pins on each look, size pickers (bottom sheet on phones), "add the full look" that never guesses a size
- Complete-look discount, calculated on the server
- Bag drawer, coupons, shipping per Egyptian governorate with free-shipping threshold
- Checkout as a guest or with an account; cash on delivery, card and wallet (Paymob)
- Order page with live status, order emails, accounts with order history

**Admin dashboard** (`/admin`)
- Looks builder: upload the model photo, add pieces and their colour, click the photo to place each pin
- Products with colours, sizes, stock per variant and images (resized in the browser before upload)
- Orders with status flow and automatic restock, customers, coupons, shipping fees, content pages, settings
- Roles and granular permissions: a Super admin creates staff and assigns exactly what each person can see and do, enforced on the server too
- Quick page search (Ctrl+K), grouped sidebar, row actions in dropdown menus

## Tech stack

| Layer | Choice |
|---|---|
| Pattern | MVC: Laravel API + React SPA |
| Backend | Laravel 12, Sanctum (SPA cookie auth), Spatie Permission |
| Frontend | React 19, React Router 7, Vite 8, react-i18next, GSAP |
| Styling | Bootstrap 5.3 with a custom Sass theme, postcss-rtlcss for RTL |
| Database | MySQL / MariaDB |
| Payments | Paymob (card + mobile wallets), cash on delivery |
| Hosting | Hostinger shared hosting, one subdomain per site |

## Project structure

```
backend/    Laravel 12 API, admin endpoints, payments, emails, tests (PHPUnit)
frontend/   React app (store + admin), builds into backend/public/spa
deploy/     build-hostinger.ps1: builds the upload package for shared hosting
```

## Run locally

Requirements: PHP 8.2+, Composer, Node 20+, MySQL.

```bash
# backend
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve            # http://localhost:8000

# frontend (second terminal)
cd frontend
npm install
npm run dev                  # http://localhost:5173 (proxies /api to :8000)
```

Set `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` in `backend/.env` before seeding: the seeder creates that account as the first Super admin.

Run the tests against a separate `_test` database:

```bash
cd backend && php artisan test
```

## Deploy

`deploy/build-hostinger.ps1` builds the React app, installs production PHP packages and outputs a zip split into `nodra-app` (kept outside the web root) and `nodra-web` (the subdomain folder), plus a production `.env` template with a fresh app key.

---

<div align="center">

Developed by Eng/ <a href="https://www.linkedin.com/in/almutasim-bellah/" target="_blank" rel="noopener noreferrer">Al-Mutasim Bellah</a>

</div>
