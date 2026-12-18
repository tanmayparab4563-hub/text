
const express = require("express");
const { sql, getPool } = require("../config/db");
const {
  validateTask,
} = require("../utils/validators");

const router = express.Router();

// Your database supports two statuses through IsCompleted (BIT).
const TASK_STATUSES = ["Pending", "Completed"];

// --------------------------------------------------
// LOAD CATEGORIES
// --------------------------------------------------
async function loadCategories(pool) {
  const result = await pool.request().query(`
    SELECT CategoryID, CategoryName
    FROM dbo.Categories
    ORDER BY CategoryName
  `);

  return result.recordset;
}

// --------------------------------------------------
// NORMALIZE CATEGORY ID
// --------------------------------------------------
function normalizeCategoryId(categoryId) {
  if (!categoryId || categoryId === "") return null;

  const value = Number(categoryId);

  return Number.isInteger(value) && value > 0 ? value : null;
}

// --------------------------------------------------
// VALIDATE CATEGORY
// --------------------------------------------------
function validateSelectedCategory(categoryId, categories) {
  if (categoryId === null) return [];

  return categories.some(
    category => category.CategoryID === categoryId
  )
    ? []
    : ["Please select a valid category."];
}

// --------------------------------------------------
// VALIDATE TASK ID
// --------------------------------------------------
function normalizeTaskId(id) {
  const value = Number(id);

  return Number.isInteger(value) && value > 0 ? value : null;
}

// --------------------------------------------------
// GET /tasks
// DISPLAY LOGGED-IN USER'S TASKS
// --------------------------------------------------
router.get("/", async (req, res, next) => {
  try {
    const pool = await getPool();

    const result = await pool.request()
      .input("UserID", sql.Int, req.user.id)
      .query(`
        SELECT
          t.TaskID,
          t.UserID,
          t.CategoryID,
          t.Title,
          t.Description,
          t.IsCompleted,
          CASE
            WHEN t.IsCompleted = 1 THEN 'Completed'
            ELSE 'Pending'
          END AS Status,
          t.DueDate,
          t.CreatedAt,
          c.CategoryName

        FROM dbo.Tasks AS t

        LEFT JOIN dbo.Categories AS c
          ON t.CategoryID = c.CategoryID

        WHERE t.UserID = @UserID

        ORDER BY
          CASE WHEN t.DueDate IS NULL THEN 1 ELSE 0 END,
          t.DueDate ASC,
          t.TaskID DESC
      `);

    return res.render("tasks/list", {
      tasks: result.recordset
    });

  } catch (err) {
    console.error("TASK LIST ERROR:", err);
    next(err);
  }
});

// --------------------------------------------------
// GET /tasks/new
// DISPLAY NEW TASK FORM
// --------------------------------------------------
router.get("/new", async (req, res, next) => {
  try {
    const pool = await getPool();

    const categories = await loadCategories(pool);

    return res.render("tasks/new", {
      errors: [],
      statuses: TASK_STATUSES,
      categories,
      formData: {
        status: "Pending"
      }
    });

  } catch (err) {
    console.error("NEW TASK PAGE ERROR:", err);
    next(err);
  }
});

// --------------------------------------------------
// POST /tasks/new
// CREATE NEW TASK
// --------------------------------------------------
router.post("/new", async (req, res, next) => {
  try {
    const {
      title,
      description,
      categoryId,
      dueDate,
      status
    } = req.body;

    const pool = await getPool();

    const normalizedCategoryId =
      normalizeCategoryId(categoryId);

    const categories = await loadCategories(pool);

    const errors = [
      ...validateTask({
        title,
        description,
        categoryId,
        dueDate,
        status
      }),
      ...validateSelectedCategory(
        normalizedCategoryId,
        categories
      )
    ];

    if (errors.length > 0) {
      return res.status(400).render("tasks/new", {
        errors,
        statuses: TASK_STATUSES,
        categories,
        formData: {
          title,
          description,
          categoryId,
          dueDate,
          status
        }
      });
    }

    const isCompleted = status === "Completed";

    await pool.request()
      .input("Title", sql.NVarChar(150), title.trim())
      .input(
        "Description",
        sql.NVarChar(500),
        description ? description.trim() : null
      )
      .input("UserID", sql.Int, req.user.id)
      .input("CategoryID", sql.Int, normalizedCategoryId)
      .input("IsCompleted", sql.Bit, isCompleted)
      .input("DueDate", sql.Date, dueDate || null)
      .query(`
        INSERT INTO dbo.Tasks
        (
          Title,
          Description,
          UserID,
          CategoryID,
          IsCompleted,
          DueDate
        )
        VALUES
        (
          @Title,
          @Description,
          @UserID,
          @CategoryID,
          @IsCompleted,
          @DueDate
        )
      `);

    return res.redirect("/tasks");

  } catch (err) {
    console.error("CREATE TASK ERROR:", err);
    next(err);
  }
});

// --------------------------------------------------
// FIND TASK OWNED BY LOGGED-IN USER
// --------------------------------------------------
async function findOwnedTask(pool, taskId, userId) {
  const result = await pool.request()
    .input("TaskID", sql.Int, taskId)
    .input("UserID", sql.Int, userId)
    .query(`
      SELECT
        TaskID,
        UserID,
        Title,
        Description,
        CategoryID,
        IsCompleted,
        CASE
          WHEN IsCompleted = 1 THEN 'Completed'
          ELSE 'Pending'
        END AS Status,
        DueDate,
        CreatedAt
      FROM dbo.Tasks
      WHERE TaskID = @TaskID
        AND UserID = @UserID
    `);

  return result.recordset[0] || null;
}

// --------------------------------------------------
// GET /tasks/:id/edit
// DISPLAY EDIT FORM
// --------------------------------------------------
router.get("/:id/edit", async (req, res, next) => {
  try {
    const taskId = normalizeTaskId(req.params.id);

    if (!taskId) {
      return res.status(400).send("Invalid task ID.");
    }

    const pool = await getPool();

    const task = await findOwnedTask(
      pool,
      taskId,
      req.user.id
    );

    if (!task) {
      return res.status(404).render("tasks/not-found");
    }

    const categories = await loadCategories(pool);

    return res.render("tasks/edit", {
      errors: [],
      statuses: TASK_STATUSES,
      categories,
      task,
      formData: {
        title: task.Title,
        description: task.Description || "",
        dueDate: task.DueDate
          ? new Date(task.DueDate).toISOString().slice(0, 10)
          : "",
        status: task.Status,
        categoryId: task.CategoryID
      }
    });

  } catch (err) {
    console.error("EDIT TASK PAGE ERROR:", err);
    next(err);
  }
});

// --------------------------------------------------
// POST /tasks/:id/edit
// UPDATE TASK
// --------------------------------------------------
router.post("/:id/edit", async (req, res, next) => {
  try {
    const taskId = normalizeTaskId(req.params.id);

    if (!taskId) {
      return res.status(400).send("Invalid task ID.");
    }

    const {
      title,
      description,
      categoryId,
      dueDate,
      status
    } = req.body;

    const pool = await getPool();

    const task = await findOwnedTask(
      pool,
      taskId,
      req.user.id
    );

    if (!task) {
      return res.status(404).render("tasks/not-found");
    }

    const normalizedCategoryId =
      normalizeCategoryId(categoryId);

    const categories = await loadCategories(pool);

    const errors = [
      ...validateTask({
        title,
        description,
        categoryId,
        dueDate,
        status
      }),
      ...validateSelectedCategory(
        normalizedCategoryId,
        categories
      )
    ];

    if (errors.length > 0) {
      return res.status(400).render("tasks/edit", {
        errors,
        statuses: TASK_STATUSES,
        categories,
        task,
        formData: {
          title,
          description,
          categoryId: normalizedCategoryId,
          dueDate,
          status
        }
      });
    }

    const isCompleted = status === "Completed";

    await pool.request()
      .input("TaskID", sql.Int, taskId)
      .input("UserID", sql.Int, req.user.id)
      .input("Title", sql.NVarChar(150), title.trim())
      .input(
        "Description",
        sql.NVarChar(500),
        description ? description.trim() : null
      )
      .input("CategoryID", sql.Int, normalizedCategoryId)
      .input("IsCompleted", sql.Bit, isCompleted)
      .input("DueDate", sql.Date, dueDate || null)
      .query(`
        UPDATE dbo.Tasks
        SET
          Title = @Title,
          Description = @Description,
          CategoryID = @CategoryID,
          IsCompleted = @IsCompleted,
          DueDate = @DueDate
        WHERE TaskID = @TaskID
          AND UserID = @UserID
      `);

    if (req.xhr) {
      return res.json({ success: true });
    }

    return res.redirect("/tasks");

  } catch (err) {
    console.error("UPDATE TASK ERROR:", err);
    next(err);
  }
});

// --------------------------------------------------
// POST /tasks/:id/delete
// DELETE TASK
// --------------------------------------------------
router.post("/:id/delete", async (req, res, next) => {
  try {
    const taskId = normalizeTaskId(req.params.id);

    if (!taskId) {
      return res.status(400).send("Invalid task ID.");
    }

    const pool = await getPool();

    await pool.request()
      .input("TaskID", sql.Int, taskId)
      .input("UserID", sql.Int, req.user.id)
      .query(`
        DELETE FROM dbo.Tasks
        WHERE TaskID = @TaskID
          AND UserID = @UserID
      `);

    return res.redirect("/tasks");

  } catch (err) {
    console.error("DELETE TASK ERROR:", err);
    next(err);
  }
});

module.exports = router;
