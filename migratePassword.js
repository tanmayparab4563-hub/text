require("dotenv").config();

const bcrypt = require("bcryptjs");
const { sql, getPool } = require("./config/db");

async function migratePasswords() {
    try {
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

            await pool.request()
                .input("Email", sql.NVarChar(150), user.email)
                .input("PasswordHash", sql.NVarChar(255), hashedPassword)
                .query(`
                    UPDATE dbo.Users
                    SET PasswordHash = @PasswordHash
                    WHERE Email = @Email
                `);

            console.log(`Updated: ${user.email}`);
        }

        console.log("Password migration completed.");

    } catch (error) {
        console.error("Migration failed:", error);
    } finally {
        await sql.close();
    }
}

migratePasswords();
