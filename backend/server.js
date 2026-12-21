require("dotenv").config();
const http = require("http");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { URL } = require("url");
const { pool, initializeDatabase } = require("./database");

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
const FRONTEND = path.join(__dirname, "..", "public");

if (!process.env.DATABASE_URL || !JWT_SECRET) {
  console.error("Missing DATABASE_URL or JWT_SECRET. Copy .env.example to .env and configure it.");
  process.exit(1);
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error("Invalid JSON body")); }
    });
    req.on("error", reject);
  });
}

function getUser(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  try { return jwt.verify(token, JWT_SECRET); }
  catch { return null; }
}

async function requireUser(req, res) {
  const user = getUser(req);
  if (!user) {
    send(res, 401, { error: "Please log in again." });
    return null;
  }
  return user;
}

async function api(req, res, url) {
  const route = url.pathname;
  const method = req.method;

  if (route === "/api/health" && method === "GET") {
    return send(res, 200, { status: "ok", app: "myNotes" });
  }

  if (route === "/api/auth/register" && method === "POST") {
    const body = await readBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
      return send(res, 400, { error: "Enter a valid name, email, and password of at least 8 characters." });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    try {
      const result = await pool.query(
        "INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email",
        [name, email, passwordHash]
      );
      const user = result.rows[0];
      for (const category of ["Personal", "Study", "Work", "Ideas", "Others"]) {
        await pool.query("INSERT INTO categories(user_id,name) VALUES($1,$2) ON CONFLICT DO NOTHING", [user.id, category]);
      }
      return send(res, 201, { message: "Account created. You can now log in." });
    } catch (error) {
      if (error.code === "23505") return send(res, 409, { error: "An account with this email already exists." });
      throw error;
    }
  }

  if (route === "/api/auth/login" && method === "POST") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const result = await pool.query("SELECT id,name,email,password_hash FROM users WHERE email=$1", [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return send(res, 401, { error: "Incorrect email or password." });
    }
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
    return send(res, 200, { token, user: { id: user.id, name: user.name, email: user.email } });
  }

  if (route.startsWith("/api/")) {
    const user = await requireUser(req, res);
    if (!user) return;
    const userId = user.id;

    if (route === "/api/auth/me" && method === "GET") {
      const result = await pool.query("SELECT id,name,email FROM users WHERE id=$1", [userId]);
      if (!result.rows[0]) return send(res, 404, { error: "User not found." });
      return send(res, 200, { user: result.rows[0] });
    }

    if (route === "/api/auth/profile" && method === "PUT") {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return send(res, 400, { error: "Enter a valid name and email." });
      }
      try {
        const result = await pool.query(
          "UPDATE users SET name=$1,email=$2 WHERE id=$3 RETURNING id,name,email",
          [name, email, userId]
        );
        return send(res, 200, { user: result.rows[0] });
      } catch (error) {
        if (error.code === "23505") return send(res, 409, { error: "That email is already in use." });
        throw error;
      }
    }

    if (route === "/api/notes" && method === "GET") {
      const result = await pool.query(
        `SELECT n.id,n.title,n.content,n.is_pinned AS pinned,n.is_archived AS archived,
                n.created_at AS "createdAt",n.updated_at AS "updatedAt",
                c.id AS "categoryId",c.name AS category
         FROM notes n LEFT JOIN categories c ON c.id=n.category_id
         WHERE n.user_id=$1 ORDER BY n.updated_at DESC`, [userId]);
      return send(res, 200, { notes: result.rows });
    }

    if (route === "/api/notes" && method === "POST") {
      const body = await readBody(req);
      const title = String(body.title || "").trim();
      const content = String(body.content || "");
      const categoryId = Number(body.categoryId);
      if (!title) return send(res, 400, { error: "A note title is required." });
      const category = await pool.query("SELECT id FROM categories WHERE id=$1 AND user_id=$2", [categoryId, userId]);
      if (!category.rows[0]) return send(res, 400, { error: "Choose a valid category." });
      const result = await pool.query(
        `INSERT INTO notes(user_id,category_id,title,content)
         VALUES($1,$2,$3,$4)
         RETURNING id,title,content,is_pinned AS pinned,is_archived AS archived,
                   created_at AS "createdAt",updated_at AS "updatedAt"`,
        [userId, categoryId, title, content]);
      return send(res, 201, { note: { ...result.rows[0], categoryId, category: (await pool.query("SELECT name FROM categories WHERE id=$1", [categoryId])).rows[0].name } });
    }

    const noteMatch = route.match(/^\/api\/notes\/(\d+)$/);
    if (noteMatch && method === "PUT") {
      const body = await readBody(req);
      const id = Number(noteMatch[1]);
      const title = String(body.title || "").trim();
      const content = String(body.content || "");
      const categoryId = Number(body.categoryId);
      if (!title) return send(res, 400, { error: "A note title is required." });
      const result = await pool.query(
        `UPDATE notes n SET title=$1,content=$2,category_id=$3,updated_at=NOW()
         WHERE n.id=$4 AND n.user_id=$5
           AND EXISTS(SELECT 1 FROM categories c WHERE c.id=$3 AND c.user_id=$5)
         RETURNING n.id,n.title,n.content,n.is_pinned AS pinned,n.is_archived AS archived,
                   n.created_at AS "createdAt",n.updated_at AS "updatedAt",n.category_id AS "categoryId"`,
        [title, content, categoryId, id, userId]);
      if (!result.rows[0]) return send(res, 404, { error: "Note or category not found." });
      const cat = await pool.query("SELECT name FROM categories WHERE id=$1", [categoryId]);
      return send(res, 200, { note: { ...result.rows[0], category: cat.rows[0].name } });
    }
    if (noteMatch && method === "DELETE") {
      const result = await pool.query("DELETE FROM notes WHERE id=$1 AND user_id=$2", [Number(noteMatch[1]), userId]);
      if (!result.rowCount) return send(res, 404, { error: "Note not found." });
      return send(res, 200, { message: "Note deleted." });
    }

    const noteAction = route.match(/^\/api\/notes\/(\d+)\/(pin|archive|restore)$/);
    if (noteAction && method === "PATCH") {
      const id = Number(noteAction[1]);
      const action = noteAction[2];
      let sql;
      if (action === "pin") sql = "UPDATE notes SET is_pinned=NOT is_pinned,updated_at=NOW() WHERE id=$1 AND user_id=$2";
      if (action === "archive") sql = "UPDATE notes SET is_archived=TRUE,updated_at=NOW() WHERE id=$1 AND user_id=$2";
      if (action === "restore") sql = "UPDATE notes SET is_archived=FALSE,updated_at=NOW() WHERE id=$1 AND user_id=$2";
      const result = await pool.query(sql, [id, userId]);
      if (!result.rowCount) return send(res, 404, { error: "Note not found." });
      return send(res, 200, { message: "Note updated." });
    }

    if (route === "/api/categories" && method === "GET") {
      const result = await pool.query(
        `SELECT c.id,c.name,COUNT(n.id)::int AS "noteCount"
         FROM categories c LEFT JOIN notes n ON n.category_id=c.id AND n.is_archived=FALSE
         WHERE c.user_id=$1 GROUP BY c.id ORDER BY c.name`, [userId]);
      return send(res, 200, { categories: result.rows });
    }

    if (route === "/api/categories" && method === "POST") {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      if (name.length < 1 || name.length > 60) return send(res, 400, { error: "Category name must be 1–60 characters." });
      try {
        const result = await pool.query("INSERT INTO categories(user_id,name) VALUES($1,$2) RETURNING id,name", [userId, name]);
        return send(res, 201, { category: result.rows[0] });
      } catch (error) {
        if (error.code === "23505") return send(res, 409, { error: "That category already exists." });
        throw error;
      }
    }

    const categoryMatch = route.match(/^\/api\/categories\/(\d+)$/);
    if (categoryMatch && method === "PUT") {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      if (name.length < 1 || name.length > 60) return send(res, 400, { error: "Category name must be 1–60 characters." });
      try {
        const result = await pool.query("UPDATE categories SET name=$1 WHERE id=$2 AND user_id=$3 RETURNING id,name", [name, Number(categoryMatch[1]), userId]);
        if (!result.rows[0]) return send(res, 404, { error: "Category not found." });
        return send(res, 200, { category: result.rows[0] });
      } catch (error) {
        if (error.code === "23505") return send(res, 409, { error: "That category already exists." });
        throw error;
      }
    }
    if (categoryMatch && method === "DELETE") {
      const id = Number(categoryMatch[1]);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const fallback = await client.query("SELECT id FROM categories WHERE user_id=$1 AND name='Others' AND id<>$2", [userId, id]);
        const exists = await client.query("SELECT id,name FROM categories WHERE id=$1 AND user_id=$2", [id, userId]);
        if (!exists.rows[0]) { await client.query("ROLLBACK"); return send(res, 404, { error: "Category not found." }); }
        if (exists.rows[0].name === "Others") { await client.query("ROLLBACK"); return send(res, 400, { error: "The Others category cannot be deleted." }); }
        let fallbackId = fallback.rows[0]?.id;
        if (!fallbackId) {
          const created = await client.query("INSERT INTO categories(user_id,name) VALUES($1,'Others') RETURNING id", [userId]);
          fallbackId = created.rows[0].id;
        }
        await client.query("UPDATE notes SET category_id=$1 WHERE user_id=$2 AND category_id=$3", [fallbackId, userId, id]);
        await client.query("DELETE FROM categories WHERE id=$1 AND user_id=$2", [id, userId]);
        await client.query("COMMIT");
        return send(res, 200, { message: "Category deleted. Its notes were moved to Others." });
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally { client.release(); }
    }

    return send(res, 404, { error: "API route not found." });
  }

  return false;
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const target = path.resolve(FRONTEND, "." + pathname);
  if (!target.startsWith(FRONTEND + path.sep) && target !== FRONTEND) {
    res.writeHead(403); return res.end("Forbidden");
  }
  fs.readFile(target, (error, data) => {
    if (error) { res.writeHead(404); return res.end("Page not found"); }
    res.writeHead(200, { "Content-Type": mime[path.extname(target)] || "application/octet-stream" });
    res.end(data);
  });
}

// Initialize the database once per server process / serverless instance.
const databaseReady = initializeDatabase();

async function handler(req, res) {
  try {
    await databaseReady;
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      const handled = await api(req, res, url);
      if (handled === false) send(res, 404, { error: "API route not found." });
    } else {
      serveStatic(req, res, url);
    }
  } catch (error) {
    console.error(error);
    if (!res.headersSent) send(res, 500, { error: "Server error. Check the deployment logs." });
  }
}

// Local development uses a normal Node HTTP server. Vercel imports handler
// through api/[...path].js and runs it as a serverless function.
if (require.main === module) {
  databaseReady
    .then(() => http.createServer(handler).listen(PORT, () => {
      console.log(`myNotes running at http://localhost:${PORT}`);
    }))
    .catch(error => {
      console.error("Database initialization failed:", error.message);
      process.exit(1);
    });
}

module.exports = { handler };
