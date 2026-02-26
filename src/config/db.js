
import pkg from "pg";

const { Pool } = pkg;

/*
FIRST PRINCIPLE:
Pool = connection manager.
It maintains reusable DB connections instead of opening a new one every time.
*/
export const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});


/*
Optional but VERY useful:
Test connection immediately when file loads.
*/
pool.on("connect", () => {
  console.log("✅ Connected to PostgreSQL");
});

pool.on("error", (err) => {
  console.error("❌ Unexpected DB error", err);
});