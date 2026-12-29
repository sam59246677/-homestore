# HomeStore

A full-stack home appliances e-commerce application built with React, TypeScript, Node.js, Express, and PostgreSQL.

HomeStore is a portfolio project demonstrating e-commerce workflows, role-based access control, inventory management, supplier operations, and order processing.

## Features

### Customer
- Browse products and categories.
- View product details, images, and availability.
- Register, log in, and manage an account.
- Manage shopping cart and delivery addresses.
- Place orders and complete simulated payments.

### Admin
- Manage products and inventory.
- Review inventory movements.
- View incoming supplier shipments.
- Confirm shipment receipts and update store inventory.

### Supplier
- Manage supplier product prices and stock.
- View purchase orders.
- Create shipments containing items from purchase orders.
- Mark shipments as shipped.

### Backend workflows
- Session-based authentication.
- Role-based authorization.
- Inventory reservation during checkout.
- Inventory consumption after successful payment.
- Reservation release after failed or expired payments.
- Background order processing through an Outbox Worker.
- Supplier purchase order and shipment workflows.
- Transaction-based inventory receipt processing.

## Tech Stack

### Frontend
- React 19
- TypeScript
- Vite
- Tailwind CSS 4
- React Router
- TanStack Query
- Redux Toolkit
- Lucide React

### Backend
- Node.js
- Express 5
- PostgreSQL
- node-postgres (`pg`)
- Express Session
- connect-pg-simple
- bcrypt
- Zod

## Project Structure

```text
homestore/
├── client/
│   └── src/
│       ├── components/
│       ├── hooks/
│       ├── pages/
│       ├── services/
│       ├── types/
│       └── App.tsx
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── middlewares/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── validators/
│   │   ├── workers/
│   │   └── server.js
│   └── .env.example
│
├── database/
│   ├── migrations/
│   └── seeds/
│
└── .gitignore
```

## Requirements

- Node.js 22 or later
- npm
- PostgreSQL
- Git

## Local Setup

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd homestore
```

### 2. Configure the database

Create a PostgreSQL database for HomeStore.

Run the SQL migration files in `database/migrations/` in numerical order, starting with:

```text
001_initial_schema.sql
```

and ending with:

```text
038_prevent_cancelling_shipped_shipments.sql
```

After applying all migrations, run the seed files in this order:

```text
001_roles.sql
002_product_attributes.sql
```

The SQL files are provided in the repository. They must be applied to the database before starting the application.

### 3. Configure the backend

Open a terminal:

```bash
cd server
npm install
```

Create your local environment file from the example:

**PowerShell:**

```powershell
Copy-Item .env.example .env
```

Update `.env` with your local PostgreSQL credentials and a secure session secret.

Required environment variables:

| Variable | Description |
|---|---|
| `PORT` | Backend server port |
| `NODE_ENV` | Application environment |
| `CLIENT_URL` | Frontend origin |
| `DB_HOST` | PostgreSQL host |
| `DB_PORT` | PostgreSQL port |
| `DB_NAME` | Database name |
| `DB_USER` | Database username |
| `DB_PASSWORD` | Database password |
| `SESSION_SECRET` | Session signing secret |
| `ENABLE_MOCK_PAYMENT` | Controls mock payment availability in production |

Never commit your actual `.env` file or database credentials.

### 4. Start the backend API

From the `server` directory:

```bash
npm run dev
```

The API runs at:

```text
http://localhost:3000
```

### 5. Start the Outbox Worker

Open another terminal:

```bash
cd server
npm run worker
```

The worker processes background events, including supplier purchase order creation after successful payments.

The worker must remain running alongside the API for background processing.

### 6. Start the frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

The frontend runs at:

```text
http://localhost:5173
```

Vite is configured to proxy `/api` and `/uploads` requests to the backend at `http://localhost:3000` during development. This allows the frontend to use relative API and upload paths.

## Available Scripts

### Frontend

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and create a production build |
| `npm run lint` | Run ESLint |
| `npm run preview` | Preview the production build |

### Backend

| Command | Description |
|---|---|
| `npm run dev` | Start the API with Nodemon |
| `npm start` | Start the API |
| `npm run worker` | Start the background worker |

## Inventory and Order Workflow

1. A customer adds products to the shopping cart.
2. During checkout, available inventory is reserved.
3. A successful payment consumes the reserved inventory.
4. A payment failure or expired reservation releases the reserved quantity.
5. The payment transaction creates an Outbox event.
6. The background worker processes the event and creates a supplier purchase order.
7. The supplier creates and ships a shipment.
8. An administrator confirms the actual receipt.
9. Store inventory is updated only after receipt confirmation.

Inventory movements are recorded to maintain a history of stock changes.

## Payment Notice

This project currently uses simulated payments for demonstration purposes.

It is not connected to a real payment gateway and should not be used to process real customer payments.

## Development Status

HomeStore is a portfolio project focused on demonstrating full-stack development, backend architecture, database design, and practical e-commerce business workflows.

Some production concerns, such as real payment gateway integration and deployment-specific configuration, require additional work before real-world commercial use.

## License

This project is available for portfolio and educational purposes. Add a formal license if you intend to grant others explicit reuse or distribution rights.