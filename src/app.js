const express = require('express');
const masterRoutes = require('./routes/masterRoutes');
const contestRoutes = require('./routes/contestRoutes');
const ContestController = require('./controllers/contestController');
const errorHandler = require('./middlewares/errorHandler');
const ResponseFormatter = require('./utils/response');
const logger = require('./utils/logger');

const app = express();

// CORS Middleware — allow all origins
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, ngrok-skip-browser-warning');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Body Parser Middleware
app.use(express.json());

// Request logger middleware
app.use((req, res, next) => {
  logger.info(`[HTTP] Incoming Request: ${req.method} ${req.originalUrl}`);
  next();
});

// Master routes mapping
app.use('/contest', masterRoutes); // Handles base-form-data

// Contest entity routes mapping (create, update, get)
app.use('/contest', contestRoutes);

// Contest lists endpoint mapping (plural /contests)
app.get('/contests', ContestController.getContests);

// Health check endpoint
app.get('/health', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Backend is running',
    timestamp: new Date().toISOString()
  });
});

// 404 Route Handler
app.use((req, res) => {
  logger.warn(`[HTTP] Route Not Found: ${req.method} ${req.originalUrl}`);
  return ResponseFormatter.error(res, `API endpoint not found: ${req.method} ${req.originalUrl}`, [], 404);
});

// Centralized Error Handler Middleware
app.use(errorHandler);

module.exports = app;
