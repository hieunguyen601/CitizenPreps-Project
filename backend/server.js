import express from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import pool from "./db.js";
import jwt from "jsonwebtoken";

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;
app.use(cors());
app.use(express.json());

app.get("/api/languages", async (req, res) => {
  try {
    const result = await pool.query(
      `select code, name, native_name
        from languages
        where is_active = TRUE
        order by (code = 'vi') desc, name asc;`,
    );
    res.status(200).json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.get("/api/testVersion", async (req, res) => {
  try {
    const result = await pool.query(`
        select name, total_questions, exam_questions, passing_score
        from test_versions
        where is_active = True
        order by id asc;
        `);
    res.status(200).json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.get("/api/categories", async (req, res) => {
  try {
    const result = await pool.query(
      `select id, name, slug
        from categories
        order by id asc;
        `,
    );

    res.status(200).json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.get("/api/questions", async (req, res) => {
  try {
    const lang = req.query.lang || "vi";

    if (!["en", "vi", "es"].includes(lang)) {
      return res.status(400).json({
        message: "Unsupported language",
      });
    }
    const result = await pool.query(
      `
        select q.id, q.question_number, q.category_id,
        q.test_version_id, en.question_text as question_en,
        qt.question_text as question_translated
        
        from questions q
        join question_translations en
            on q.id = en.question_id
            and en.language_code = 'en'
        left join question_translations qt
            on q.id = qt.question_id
            and qt.language_code = $1
        where q.is_active = TRUE
        order by q.question_number asc;
        `,
      [lang],
    );

    res.status(200).json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.get("/api/questions/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const lang = req.query.lang || "vi";

    if (!Number.isInteger(id) || id <= 0 || id > 2147483647) {
      return res.status(400).json({
        message: "Invalid question ID",
      });
    }

    if (!["en", "vi", "es"].includes(lang)) {
      return res.status(400).json({
        message: "Unsupported language",
      });
    }

    const questions = await pool.query(
      `
        select q.id, q.question_number, q.category_id,
        q.test_version_id, en.question_text as question_en,
        qt.question_text as question_translated
        
        from questions q
        join question_translations en
            on q.id = en.question_id
            and en.language_code = 'en'
        left join question_translations qt
            on q.id = qt.question_id
            and qt.language_code = $1
        where q.is_active = TRUE and q.id = $2;
        `,
      [lang, id],
    );

    if (questions.rows.length === 0) {
      return res.status(404).json({
        message: "Question not found",
      });
    }

    const answers = await pool.query(
      `
        select a.id, a.question_id, a.display_order,
        en.answer_text as answer_en,
        at.answer_text as answer_translated
        
        from answers a
        join answer_translations en
            on a.id = en.answer_id
            and en.language_code = 'en'
        left join answer_translations at
            on a.id = at.answer_id
            and at.language_code = $1
        where a.is_active = True and a.question_id = $2
        order by a.display_order asc;
        `,
      [lang, id],
    );

    res.status(200).json({
      ...questions.rows[0],
      answers: answers.rows,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const {
      first_name,
      last_name,
      username,
      password,
      preferred_language = "vi",
    } = req.body;

    if (!first_name || !last_name || !username || !password) {
      return res.status(400).json({
        message: "All required field must be provided",
      });
    }

    if (
      typeof username !== "string" ||
      !/^[a-zA-Z0-9_]{3,30}$/.test(username)
    ) {
      return res.status(400).json({
        message: "Invalid username format",
      });
    }

    const normalizedUsername = username.toLowerCase();

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Password must be at least 8 characters",
      });
    }

    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({
        message: "Password must not exceed 72 bytes",
      });
    }

    if (!["en", "vi", "es"].includes(preferred_language)) {
      return res.status(400).json({
        message: "Unsupported language",
      });
    }

    const existingUser = await pool.query(
      `
      select id from users
      where username = $1
      `,
      [normalizedUsername],
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        message: "The user is already registered",
      });
    }

    const saltRounds = 12;

    const hashed_password = await bcrypt.hash(password, saltRounds);

    const result = await pool.query(
      `
        insert into users (first_name, last_name, username, password_hash, preferred_language)
        values ($1, $2, $3, $4, $5)
        returning id, first_name, last_name,
          username, preferred_language, created_at;
        `,
      [
        first_name,
        last_name,
        normalizedUsername,
        hashed_password,
        preferred_language,
      ],
    );

    res.status(201).json({
      message: "Account is signed up successfully",
      data: result.rows[0],
    });
  } catch (error) {
    if (error.code == "23505") {
      return res.status(409).json({
        message: "Username is already registered",
      });
    }
    console.error(error);
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.post("/api/auth/signin", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Username and password are required",
      });
    }

    if (Buffer.byteLength(password, "utf-8") > 72) {
      return res.status(400).json({
        message: "Invalid password length",
      });
    }

    const normalizeUsername = username.toLowerCase();
    const result = await pool.query(
      `
      select id, first_name, last_name, username, password_hash, preferred_language from users where username = $1
      `,
      [normalizeUsername],
    );
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({
        message: "Username or password is incorrect. Please try again!",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        message: "Username or password is incorrect. Please try again!",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
      },
      process.env.SECRET_KEY,
      { expiresIn: "2h" },
    );

    res.status(200).json({
      message: " You signed in successfully",
      token,
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        username: user.username,
        preferred_language: user.preferred_language,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server error",
    });
  }
});

app.listen(port, () => {
  console.log("Server running on port", port);
});
