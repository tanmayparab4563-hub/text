
// routes/authRoutes.js

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const { sql, getPool } = require("../config/db");
const {
  validateRegistration,
  validateLogin
} = require("../utils/validators");

const router = express.Router();

const SALT_ROUNDS = 10;

// Normalize email consistently.
function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

// --------------------------------------------------
// GET /register
// --------------------------------------------------

router.get("/register", (req, res) => {
  if (req.user) {
    return res.redirect("/tasks");
  }

  res.render("auth/register", {
    errors: [],
    formData: {}
  });
});

// --------------------------------------------------
// POST /register
// --------------------------------------------------

router.post("/register", async (req, res, next) => {
  const { fullName, password, confirmPassword } = req.body;
  const email = normalizeEmail(req.body.email);

  const errors = validateRegistration({
    fullName,
    email,
    password,
    confirmPassword
  });

  if (errors.length > 0) {
    return res.status(400).render("auth/register", {
      errors,
      formData: { fullName, email }
    });
  }

  try {
    const pool = await getPool();

    // Check whether the email already exists.
    const existing = await pool
      .request()
      .input("Email", sql.NVarChar(150), email)
      .query(`
        SELECT UserID
        FROM dbo.Users
        WHERE Email = @Email
      `);

    if (existing.recordset.length > 0) {
      return res.status(400).render("auth/register", {
        errors: ["An account with this email already exists."],
        formData: { fullName, email }
      });
    }

    // Hash the password before storing it.
    const passwordHash = await bcrypt.hash(
      password,
      SALT_ROUNDS
    );

    // IMPORTANT:
    // Your actual SQL Server column is Username,
    // NOT FullName.

    await pool
      .request()
      .input(
        "Username",
        sql.NVarChar(100),
        fullName.trim()
      )
      .input(
        "Email",
        sql.NVarChar(150),
        email
      )
      .input(
        "PasswordHash",
        sql.NVarChar(255),
        passwordHash
      )
      .query(`
        INSERT INTO dbo.Users
          (Username, Email, PasswordHash)
        VALUES
          (@Username, @Email, @PasswordHash)
      `);

    return res.redirect("/login?registered=1");

  } catch (err) {
    console.error("Registration error:", err);
    next(err);
  }
});

// --------------------------------------------------
// GET /login
// --------------------------------------------------

router.get("/login", (req, res) => {
  if (req.user) {
    return res.redirect("/tasks");
  }

  res.render("auth/login", {
    errors: [],
    formData: {},
    registered: req.query.registered === "1"
  });
});

// --------------------------------------------------
// POST /login
// --------------------------------------------------

router.post("/login", async (req, res, next) => {
  const email = normalizeEmail(req.body.email);
  const { password } = req.body;

  const errors = validateLogin({
    email,
    password
  });

  if (errors.length > 0) {
    return res.status(400).render("auth/login", {
      errors,
      formData: { email },
      registered: false
    });
  }

  try {
    const pool = await getPool();

    // IMPORTANT:
    // Username AS FullName maps the real database
    // column to the existing JavaScript property.

    const result = await pool
      .request()
      .input("Email", sql.NVarChar(150), email)
      .query(`
        SELECT
          UserID,
          Username AS FullName,
          Email,
          PasswordHash
        FROM dbo.Users
        WHERE Email = @Email
      `);

    const user = result.recordset[0];

    if (!user) {
      return res.status(400).render("auth/login", {
        errors: ["Invalid email or password."],
        formData: { email },
        registered: false
      });
    }

    // Verify the submitted password against bcrypt hash.
    const passwordMatches = await bcrypt.compare(
      password,
      user.PasswordHash
    );

    if (!passwordMatches) {
      return res.status(400).render("auth/login", {
        errors: ["Invalid email or password."],
        formData: { email },
        registered: false
      });
    }

    // Ensure JWT secret is configured.
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing from .env");
    }

    // Generate authentication token.
    const token = jwt.sign(
      {
        id: user.UserID,
        fullName: user.FullName,
        email: user.Email
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "2h"
      }
    );

    // Store JWT in secure HTTP-only cookie.
    res.cookie("token", token, {
      httpOnly: true,
      secure: false, // Set true when using HTTPS.
      sameSite: "lax",
      maxAge: 2 * 60 * 60 * 1000,
      path: "/"
    });

    console.log("Login successful:", user.Email);

    // Redirect authenticated user.
    return res.redirect("/tasks");

  } catch (err) {
    console.error("Login error:", err);
    next(err);
  }
});

// --------------------------------------------------
// GET /logout
// --------------------------------------------------

router.get("/logout", (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    path: "/"
  });

  res.redirect("/login");
});

module.exports = router;
