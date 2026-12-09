
const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const { xss } = require("express-xss-sanitizer");
const rateLimiter = require("express-rate-limit");

const prisma = require("./db/prisma");
const timeRouter = require("./routes/timeRoutes");
const userRouter = require("./routes/userRoutes");
const taskRouter = require("./routes/taskRoutes");
const analyticsRouter = require("./routes/analyticsRoutes");
const jwtMiddleware = require("./middleware/jwtMiddleware");
const notFound = require("./middleware/not-found");
const errorHandler = require("./middleware/error-handler");

const app = express();

app.set("trust proxy", 1);

// Rate limiting comes before other middleware.
app.use(
  rateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 100,
  }),
);

app.use(helmet());

// Parse request bodies and cookies.
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Sanitize incoming request data.
app.use(xss());

// Database health check using Prisma.
app.get("/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: "ok",
      db: "connected",
    });
  } catch (error) {
    res.status(500).json({
      status: "error",
      db: "not connected",
      error: error.message,
    });
  }
});

// Existing time routes.
app.use("/api", timeRouter);

// Protect logoff while leaving registration and logon public.
app.use("/api/users/logoff", jwtMiddleware);

// User routes.
app.use("/api/users", userRouter);

// Protected task routes.
app.use("/api/tasks", jwtMiddleware, taskRouter);

// Protected analytics routes.
app.use("/api/analytics", jwtMiddleware, analyticsRouter);

app.get("/", (req, res) => {
  res.send("Hello, World!");
});

app.post("/testpost", (req, res) => {
  res.status(200).json({ message: "POST route works" });
});

// Keep not-found and error handling after the routes.
app.use(notFound);
app.use(errorHandler);

const port = process.env.PORT || 3000;

const server = app.listen(port, () => {
  console.log(`Server is listening on port ${port}...`);
});

// Gracefully shut down the server and database connections.
let isShuttingDown = false;

async function shutdown(code = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log("Shutting down server...");

  server.close(async (error) => {
    if (error) {
      console.error("Error closing server:", error);
      code = 1;
    }

    try {
      await prisma.$disconnect();
      console.log("Prisma disconnected");
    } catch (prismaError) {
      console.error("Error disconnecting Prisma:", prismaError);
      code = 1;
    }

    process.exit(code);
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

module.exports = { app, server };
