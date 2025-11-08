# Vibe Commerce — Gowshik

## Stack
- Frontend: React (Vite)
- Backend: Node/Express, Mongoose, PDFKit
- DB: MongoDB (local or Atlas)

## Running Locally
### 0) Start MongoDB
- Local: `mongod` running on default port (27017), or
- Atlas: create a connection string.

### 1) Backend

cd backend
npm install
cp .env.example .env  # edit MONGO_URI if needed
npm run dev
# Backend at http://localhost:5000


### 2) Frontend (new terminal)

cd frontend
npm install
npm run dev
# App at http://localhost:3000


## API
- GET /api/products
- POST /api/cart → { productId, qty }
- PUT /api/cart/:id → { qty }
- DELETE /api/cart/:id
- GET /api/cart
- POST /api/checkout → { cartItems, name, email }` ⇒ `{ receipt: { id, total, name, email, timestamp, pdfUrl } }

## Invoice
- Generated via PDFKit at checkout
- Saved to /backend/invoices/INV-*.pdf
- Response includes `pdfUrl` for **download**
- On-screen invoice has **Print** button and print-friendly CSS

## Notes
- Products are seeded into MongoDB from `products.json` on first run.
- Images are served from `/images` by the backend.
