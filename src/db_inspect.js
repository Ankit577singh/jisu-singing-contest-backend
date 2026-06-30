const mysql = require('mysql2/promise');
require('dotenv').config();

async function run() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    const [tables] = await pool.query('SHOW TABLES');
    console.log('Tables in database:', tables);

    // Check users table columns
    const [userCols] = await pool.query('DESCRIBE users');
    console.log('Columns in users table:', userCols);

    // Let's query one user record to see what data looks like
    const [userRows] = await pool.query('SELECT * FROM users LIMIT 1');
    console.log('Sample user record:', userRows);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await pool.end();
  }
}

run();
