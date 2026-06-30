const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');
const { testConnection } = require('./config/db');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    logger.info('Connecting to MySQL database pool...');
    await testConnection();
    logger.info('Database connection verified successfully.');

    app.listen(PORT, () => {
      logger.info(`Singing Contest Backend listening on port ${PORT}`);
      logger.info(`Local URL: http://localhost:${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    logger.error('Failed to start server due to database connection failure:', error);
    process.exit(1);
  }
};

startServer();
