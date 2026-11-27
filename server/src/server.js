
const express = require('express');
const cors = require('cors');

const app = express();

const PORT = 3000;

// Middlewares
app.use(cors());
app.use(express.json());

// Health check route
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'HomeStore API is running',
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`HomeStore API is running on port ${PORT}`);
});