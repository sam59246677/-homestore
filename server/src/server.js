
require('dotenv').config();

const path = require('path')

const express = require('express');
const cors = require('cors');

const sessionMiddleware = require('./config/session');

const systemRoutes = require('./routes/system.routes');
const productRoutes = require('./routes/product.routes');
const categoryRoutes = require('./routes/category.routes');
const brandRoutes = require('./routes/brand.routes');
const productImageRoutes = require('./routes/product-image.routes');
const productAttributeRoutes = require('./routes/product-attribute.routes');
const productAttributeValueRoutes = require('./routes/product-attribute-value.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const authRoutes = require('./routes/auth.routes');
const cartRoutes = require('./routes/cart.routes');
const addressRoutes = require('./routes/address.routes');
const orderRoutes = require('./routes/order.routes');
const paymentRoutes = require('./routes/payment.routes');
const supplierRoutes = require('./routes/supplier.routes');

const app = express();
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')),)
const PORT = process.env.PORT || 3000;

// Trust reverse proxy in production.
// Verify proxy configuration with hosting provider before deployment.
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Allowed frontend origins
const allowedOrigins = (
  process.env.CLIENT_URL || 'http://localhost:5173'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without Origin header (e.g. Postman)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);

// Parse JSON request bodies
app.use(express.json({ limit: '1mb' }));

// Session middleware
app.use(sessionMiddleware);

// System routes
app.use('/api', systemRoutes);

// Product routes
app.use('/api/products', productRoutes);

// Category routes
app.use('/api/categories', categoryRoutes);

// Brand routes
app.use('/api/brands', brandRoutes);

// Product image routes
app.use('/api/product-images', productImageRoutes);

// Product attribute routes
app.use('/api/product-attributes', productAttributeRoutes);

// Product attribute value routes
app.use('/api/product-attribute-values', productAttributeValueRoutes);

// Inventory routes
app.use('/api/inventory', inventoryRoutes);

// Authentication routes
app.use('/api/auth', authRoutes);

app.use('/api/cart', cartRoutes);

app.use('/api/addresses', addressRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/supplier', supplierRoutes);

// Central error handler
app.use((error, req, res, next) => {

  console.error('Application error:', error.stack || error.message);

  if (res.headersSent) {
    return next(error);
  }

  if (error.message === 'Origin not allowed by CORS') {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed',
    });
  }

  return res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`HomeStore API is running on port ${PORT}`);
});
