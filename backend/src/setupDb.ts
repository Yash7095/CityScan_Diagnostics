import fs from "fs";
import path from "path";
import { pool } from "./db";

function schemaPath() {
  const local = path.join(__dirname, "schema.sql");
  if (fs.existsSync(local)) return local;
  return path.join(__dirname, "../src/schema.sql");
}

async function setup() {
  const sql = fs.readFileSync(schemaPath(), "utf8");
  await pool.query(sql);
  await pool.end();
}

setup().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
