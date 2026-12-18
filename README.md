# Rangoli Kids Ethnic — Kids Chaniya Choli Store (MERN)

Full-stack e-commerce web application built for a family-owned Kids Chaniya Choli (Children's Ethnic Wear) retail business in India.

## Tech Stack
- **Frontend:** React (Vite), Tailwind CSS, React Router DOM, Axios, Lucide React, Context API (Auth, Cart, Toast)
- **Backend:** Node.js, Express.js, MongoDB (Mongoose), JWT, Bcryptjs, Multer, Cloudinary (with local `/uploads` fallback), Razorpay SDK (toggleable alongside COD & WhatsApp Order)

## Project Structure
- `/backend`: `config/`, `controllers/`, `middleware/`, `models/`, `routes/`, `utils/`, `server.js`
- `/frontend`: `src/components/`, `src/context/`, `src/pages/`, `src/utils/`, `src/App.jsx`

## Setup & Running Locally

### 1. Backend
```bash
cd backend
npm install
```
Configure `backend/.env` (see `backend/.env.example`).
- Set `MONGO_URI` to your MongoDB connection string (or `USE_IN_MEMORY_DB=true` for quick local evaluation without a running MongoDB service).
- Optionally configure `CLOUDINARY_*` for cloud image hosting and `ENABLE_RAZORPAY=true` + `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` for online payments.

Seed sample products, admin/customer accounts, and sample orders:
```bash
npm run seed
```
Start backend server:
```bash
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

## Demo Accounts (after running `npm run seed`)
- **Admin:** `admin@rangolikids.in` / `VIRAL@123`
- **Customer:** `priya@example.com` / `customer123`
