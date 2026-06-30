# Singing Contest Management Backend Service

A production-ready Node.js + Express + MySQL backend for the Contest Creation Module of a Singing Contest. 
Designed following Clean Architecture patterns, with database transaction support, input validation schemas, and robust business limit assertions.

## Tech Stack
- **Node.js**
- **Express.js**
- **MySQL (via `mysql2`)**
- **dotenv**
- **express-validator**
- **nodemon** (development runner)

---

## Getting Started

### 1. Prerequisite Installations
Ensure you have the following installed on your machine:
- [Node.js](https://nodejs.org/) (Version >= 18.x recommended)
- [MySQL Server](https://dev.mysql.com/downloads/installer/)

### 2. Project Directory Setup
Install Node dependencies:
```bash
npm install
```

### 3. Database Setup & Seeding
1. Open your MySQL client (CLI, Workbench, phpMyAdmin, DBeaver, etc.) and create a database:
   ```sql
   CREATE DATABASE singing_contest_db;
   ```
2. Run the SQL statements inside the [schema.sql](schema.sql) file to create the tables (`contest_levels`, `contests`, `contest_rounds`, `contest_team`) and seed default levels:
   ```bash
   mysql -u your_username -p singing_contest_db < schema.sql
   ```
   *(Alternatively, copy and run the SQL code inside your database GUI tool)*.

### 4. Configuration
Create a `.env` file in the root directory (based on `.env.example`) and edit with your credentials:
```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=singing_contest_db
```

### 5. Running the Service
- **Development Mode** (with hot reload via nodemon):
  ```bash
  npm run dev
  ```
- **Production Mode**:
  ```bash
  npm start
  ```

---

## Directory Structure
```
src/
├── config/         # Database connection & configurations
├── controllers/    # Express controllers (HTTP interfaces)
├── services/       # Core business logic (Limits and constraint rules)
├── repositories/   # Database access layer
├── routes/         # Router declarations
├── validations/    # Input validation schema layers
├── middlewares/    # Custom middlewares (errorHandler, validator)
├── utils/          # Utilities (Standard responses, Logger, Custom errors)
├── app.js          # Express app bootstrap
└── server.js       # Entry point starting the server
```

---

## API Endpoints List

### Master Lookup Endpoints
- `GET /contest/levels` - Retrieves details of Star Levels (Mini, Super, Mega).
- `GET /contest/team-members` - Searches for mock users to assign roles.
- `GET /contest/rooms` - Returns list of virtual rooms.
- `GET /contest/rewards` - Returns available contestant reward asset types.
- `GET /contest/themes` - Returns room custom visual themes.

### Contest Management Endpoints
- `POST /contest/create` - Creates a new singing contest (Validates limit thresholds & writes to DB inside transaction).
- `PUT /contest/:id` - Updates contest details (transactionally resets and saves rounds and team details).
- `GET /contest/:id` - Fetches single contest layout structure.
- `GET /contests` - Fetches contests list. Supports filtering by `status`, `level_id`, and `visibility`.
