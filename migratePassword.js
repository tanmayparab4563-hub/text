// routes/migratePasswords.js

const path = require("path");

// Load .env from the main project folder
require("dotenv").config({
    path: path.join(__dirname, "../.env")
});

const bcrypt = require("bcryptjs");
const { sql, getPool } = require("../config/db");

async function migratePasswords() {
    try {
        console.log("Connecting to SQL Server...");

        const pool = await getPool();

        const users = [
            {
                email: "john@example.com",
                password: "hash123"
            },
            {
                email: "mary@example.com",
                password: "hash456"
            },
            {
                email: "alex@example.com",
                password: "hash789"
            }
        ];

        for (const user of users) {
            const hashedPassword = await bcrypt.hash(
                user.password,
                10
            );

            const result = await pool.request()
                .input("Email", sql.NVarChar(150), user.email)
                .input("PasswordHash", sql.NVarChar(255), hashedPassword)
                .query(`
                    UPDATE dbo.Users
                    SET PasswordHash = @PasswordHash
                    WHERE Email = @Email
                `);

            if (result.rowsAffected[0] > 0) {
                console.log(`Successfully updated: ${user.email}`);
            } else {
                console.log(`User not found: ${user.email}`);
            }
        }

        console.log("Password migration completed!");

    } catch (error) {
        console.error("Migration failed:", error.message);

    } finally {
        await sql.close();
    }
}

migratePasswords();
