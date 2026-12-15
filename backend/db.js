import dotenv from 'dotenv';
import pg from 'pg';
dotenv.config();

const {Pool} = pg;
const pool = new Pool({
    user: process.env.DB_USER,
    localhost: process.env.DB_HOST,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME
});

export default pool;
