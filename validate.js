
//
// utils/validators.js
// Validation helpers for Todo App
//

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// These statuses are mapped to the SQL Server IsCompleted BIT column.
const TASK_STATUSES = ["Pending", "Completed"];

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidEmail(value) {
  return isNonEmptyString(value) && EMAIL_REGEX.test(value.trim());
}

function isValidDate(value) {
  if (!isNonEmptyString(value)) return false;

  const parsed = new Date(value);

  return !Number.isNaN(parsed.getTime());
}

// --------------------------------------------------
// REGISTRATION VALIDATION
// --------------------------------------------------
function validateRegistration({
  fullName,
  email,
  password,
  confirmPassword
}) {
  const errors = [];

  if (!isNonEmptyString(fullName)) {
    errors.push("Full name is required.");
  } else if (fullName.trim().length > 100) {
    errors.push("Full name must be 100 characters or fewer.");
  }

  if (!isValidEmail(email)) {
    errors.push("A valid email address is required.");
  } else if (email.trim().length > 150) {
    errors.push("Email must be 150 characters or fewer.");
  }

  if (!isNonEmptyString(password) || password.length < 6) {
    errors.push("Password must be at least 6 characters long.");
  }

  if (password !== confirmPassword) {
    errors.push("Password and confirm password do not match.");
  }

  return errors;
}

// --------------------------------------------------
// LOGIN VALIDATION
// --------------------------------------------------
function validateLogin({ email, password }) {
  const errors = [];

  if (!isValidEmail(email)) {
    errors.push("A valid email address is required.");
  }

  if (!isNonEmptyString(password)) {
    errors.push("Password is required.");
  }

  return errors;
}

// --------------------------------------------------
// TASK VALIDATION
// --------------------------------------------------
function validateTask({
  title,
  description,
  categoryId,
  dueDate,
  status
}) {
  const errors = [];

  if (!isNonEmptyString(title)) {
    errors.push("Title is required.");
  } else if (title.trim().length > 150) {
    errors.push("Title must be 150 characters or fewer.");
  }

  if (
    description &&
    (
      typeof description !== "string" ||
      description.trim().length > 500
    )
  ) {
    errors.push("Description must be 500 characters or fewer.");
  }

  if (
    categoryId !== undefined &&
    categoryId !== null &&
    String(categoryId).trim() !== ""
  ) {
    if (!/^\d+$/.test(String(categoryId).trim())) {
      errors.push("Category must be a valid category.");
    }
  }

  if (dueDate && !isValidDate(dueDate)) {
    errors.push("Due date must be a valid date.");
  }

  if (!TASK_STATUSES.includes(status)) {
    errors.push(
      "Status must be one of: " +
      TASK_STATUSES.join(", ") +
      "."
    );
  }

  return errors;
}

// --------------------------------------------------
// EXPORTS
// --------------------------------------------------
module.exports = {
  TASK_STATUSES,
  isNonEmptyString,
  isValidEmail,
  isValidDate,
  validateRegistration,
  validateLogin,
  validateTask
};
