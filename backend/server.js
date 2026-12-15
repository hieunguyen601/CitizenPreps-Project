import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import pool from './db.js';

dotenv.config()

const app = express();
const port = process.env.PORT || 5000;
app.use(cors());
app.use(express.json());

app.get("/api/health", (req,res) => {
    res.send("Testing server...")
})

app.listen(port, () => {
    console.log("Server running on port", port);
})
