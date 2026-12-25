# ShopEase — Modern Full-Stack E-Commerce Platform

A full-stack e-commerce web application built with **Node.js, Express.js, MongoDB, Mongoose, JWT authentication**, and a responsive **vanilla HTML, CSS & JavaScript** frontend.

## Live Demo
- **Storefront**: https://ecommerce-web-app-main.vercel.app
- **Admin Portal**: https://ecommerce-web-app-main.vercel.app/admin
- **API Health Check**: https://ecommerce-web-app-main.vercel.app/api/health

## Deployment
Deployed on **Vercel** (`vercel.json` + `api/index.js` serverless entry point included).

Set these environment variables in your Vercel project settings:
- `MONGO_URI`
- `JWT_SECRET`
- `CLIENT_ORIGIN` (optional, defaults to `*`)
- `EMAIL_USER` / `EMAIL_PASS` (optional Gmail notifications)

---

## Key Features

### Storefront & Shopping Experience
- **Modern Responsive UI** — Clean gallery-style design system with `Plus Jakarta Sans` & `Inter` typography, smooth transitions, loading skeletons, empty/error states, and mobile navigation drawer.
- **Full Homepage** — Announcement bar, sticky navbar with live autocomplete search, hero banner, trust badges, featured categories, trending products, promo banner (`EASE25`), best sellers, new arrivals, customer testimonials, newsletter signup, and footer.
- **Product Discovery** — Dedicated product detail view with discount pricing, stock indicators, quantity stepper, rating breakdown bars, customer reviews (create & delete), related products, and recently viewed items.
- **Search, Filter, Sort & Pagination** — Debounced search with dropdown suggestions, dynamic categories from MongoDB, price range filter, minimum rating filter, in-stock toggle, sorting (newest, best-selling, highest rated, price low/high), active filter chips, and pagination.
- **Shopping Cart & Wishlist** — Stock-validated cart with free-shipping progress bar (`$75`), subtotal/shipping/tax/total breakdown, persistent `localStorage` cart, and MongoDB-synced wishlist for logged-in users (with guest merge on login).

### Accounts, Checkout & Orders
- **Authentication & Profile** — Secure JWT auth with bcrypt password hashing, protected routes, auto-logout on expired tokens, profile & default shipping address editor, and password change.
- **Checkout & Test Payments** — Pre-filled shipping address, standard/express delivery options, and safe test-mode payment options (`card_test`, `upi_test`, `cod`) — no raw card numbers are transmitted or stored.
- **Order Management** — Unique order numbers (`SE-...`), atomic stock deduction with automatic rollback on failure, order detail modal with visual status timeline, customer cancellation (restores stock), and optional Gmail/Nodemailer notifications.

### Admin Dashboard
- **Analytics Overview** — KPI cards (revenue, average order value, orders, low/out-of-stock products, users, newsletter subscribers), 7-day revenue bar chart, order status breakdown, and recent orders table.
- **Full Management** — Searchable Products CRUD with discounts/tags/inventory badges, Categories CRUD, Order status updates, and User role/status management.

---

## Tech Stack
- **Backend**: Node.js, Express.js 4, MongoDB, Mongoose 7, JWT, bcryptjs, Nodemailer
- **Frontend**: Vanilla HTML5, CSS3 (Custom Properties Design System), ES6+ JavaScript

---

## Project Structure

```text
ecommerce-web-app/
├── backend/
│   ├── config/
│   │   └── db.js                 # MongoDB connection
│   ├── controllers/              # Route handlers (auth, products, categories, orders, reviews, admin)
│   ├── middleware/
│   │   ├── auth.js               # JWT protect + admin role guard
│   │   └── errorHandler.js       # Centralized 404 & error handler
│   ├── models/                   # User, Product, Category, Order, Review, Newsletter
│   ├── routes/                   # Express API routers
│   ├── utils/
│   │   ├── email.js              # Optional order/status email notifications
│   │   └── helpers.js            # Regex escaping, slugify, HTML escaping, ObjectId validation
│   ├── .env.example              # Environment variable template
│   ├── seed.js                   # Sample categories, products, reviews, order & demo accounts
│   ├── server.js                 # App entry point (serves API + frontend)
│   └── package.json
├── frontend/
│   ├── index.html                # Multi-view SPA layout
│   ├── style.css                 # Responsive design system & styles
│   └── app.js                    # State, API integration, routing & UI logic
├── .gitignore
└── README.md
```

---

## Local Setup

### Prerequisites
- Node.js >= 18
- MongoDB running locally (or a MongoDB Atlas URI)

### 1. Install Dependencies
```bash
cd backend
npm install
```
*(Windows PowerShell note: if script execution blocks `npm`, use `npm.cmd` instead.)*

### 2. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and update the values:
```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/shopease
JWT_SECRET=change_this_to_a_long_random_secret
CLIENT_ORIGIN=*
# Optional email notifications (Gmail)
EMAIL_USER=
EMAIL_PASS=
```

### 3. Seed Sample Data (Optional)
Populate your database with 6 categories, 16 products, sample reviews, an example order, and demo accounts:
```bash
npm run seed
```

Demo accounts created by `seed.js`:
- **Customer**: `customer@shopease.com` / `Password123!`
- **Admin**: `admin@shopease.com` / `Password123!`

### 4. Start the Server
```bash
npm run dev
```
Open **`http://localhost:5000`** in your browser. Express serves both the REST API and the frontend automatically.

---

## API Overview

| Area | Method | Endpoint | Access |
|------|--------|----------|--------|
| Health | GET | `/api/health` | Public |
| Auth | POST | `/api/auth/register` | Public |
| Auth | POST | `/api/auth/login` | Public |
| Auth | GET | `/api/auth/me` | User |
| Profile | PUT | `/api/auth/profile` | User |
| Profile | PUT | `/api/auth/change-password` | User |
| Wishlist | GET | `/api/auth/wishlist` | User |
| Wishlist | POST | `/api/auth/wishlist/:productId` | User |
| Wishlist | POST | `/api/auth/wishlist-sync` | User |
| Products | GET | `/api/products` | Public |
| Products | GET | `/api/products/suggestions?q=` | Public |
| Products | GET | `/api/products/:id` | Public |
| Products | POST | `/api/products` | Admin |
| Products | PUT | `/api/products/:id` | Admin |
| Products | DELETE | `/api/products/:id` | Admin |
| Categories | GET | `/api/categories` | Public |
| Categories | POST | `/api/categories` | Admin |
| Categories | PUT | `/api/categories/:id` | Admin |
| Categories | DELETE | `/api/categories/:id` | Admin |
| Reviews | GET | `/api/reviews/:productId` | Public |
| Reviews | POST | `/api/reviews/:productId` | User |
| Reviews | DELETE | `/api/reviews/:id` | Owner / Admin |
| Payment | POST | `/api/payment/process` | User (test mode) |
| Orders | POST | `/api/orders` | User |
| Orders | GET | `/api/orders/my` | User |
| Orders | GET | `/api/orders/:id` | Owner / Admin |
| Orders | PUT | `/api/orders/:id/cancel` | Owner |
| Orders | GET | `/api/orders` | Admin |
| Orders | PUT | `/api/orders/:id/status` | Admin |
| Admin | GET | `/api/admin/stats` | Admin |
| Admin | GET | `/api/admin/users` | Admin |
| Admin | PUT | `/api/admin/users/:id` | Admin |
| Admin | GET | `/api/admin/newsletter` | Admin |
| Newsletter | POST | `/api/newsletter` | Public |

---

## Security Highlights
- Public registration always creates standard `user` accounts (never trusts client `role`).
- Passwords hashed with `bcryptjs`; protected routes verify both JWT and active account status.
- Safe HTML escaping across dynamic frontend rendering to prevent XSS.
- Atomic MongoDB stock updates with automatic rollback on failure and restoration on cancellation.
- Test-mode payment flow never collects or stores real card details.
