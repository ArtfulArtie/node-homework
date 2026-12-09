
const crypto = require("crypto");
const { randomUUID } = require("crypto");
const util = require("util");
const jwt = require("jsonwebtoken");
const prisma = require("../db/prisma");
const { userSchema } = require("../validation/userSchema");

const scrypt = util.promisify(crypto.scrypt);

// Hash a password using a random salt.
async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = await scrypt(password, salt, 64);

  return `${salt}:${derivedKey.toString("hex")}`;
}

// Compare a submitted password with a stored hash.
async function comparePassword(inputPassword, storedHash) {
  const [salt, storedKey] = storedHash.split(":");

  const derivedKey = await scrypt(inputPassword, salt, 64);
  const storedBuffer = Buffer.from(storedKey, "hex");

  return (
    derivedKey.length === storedBuffer.length &&
    crypto.timingSafeEqual(derivedKey, storedBuffer)
  );
}

// Cookie settings.
const cookieFlags = (req) => {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "Strict",
  };
};

// Create and set the JWT cookie.
const setJwtCookie = (req, res, user) => {
  const payload = { id: user.id, csrfToken: randomUUID() };
  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });

  res.cookie("jwt", token, {
    ...cookieFlags(req),
    maxAge: 3600000,
  });

  return payload.csrfToken;
};

async function register(req, res, next) {
  if (!req.body) req.body = {};

  let isPerson = false;

  if (req.body.recaptchaToken) {
    const token = req.body.recaptchaToken;
    const params = new URLSearchParams();

    params.append("secret", process.env.RECAPTCHA_SECRET);
    params.append("response", token);
    params.append("remoteip", req.ip);

    const response = await fetch(
      "https://www.google.com/recaptcha/api/siteverify",
      {
        method: "POST",
        body: params.toString(),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      },
    );

    const data = await response.json();

    if (data.success) isPerson = true;

    delete req.body.recaptchaToken;
  } else if (
    process.env.RECAPTCHA_BYPASS &&
    req.get("X-Recaptcha-Test") === process.env.RECAPTCHA_BYPASS
  ) {
    // Might be a test environment.
    isPerson = true;
  }

  if (!isPerson) {
    return res
      .status(400)
      .json({
        message:
          "Bot verification failed. Please complete the reCAPTCHA.",
      });
  }

  const { error, value } = userSchema.validate(req.body, {
    abortEarly: false,
  });

  if (error) {
    return res.status(400).json({ message: error.message });
  }

  const { name, password } = value;
  const email = value.email.toLowerCase();
  const hashedPassword = await hashPassword(password);

  const welcomeTaskData = [
    { title: "Complete your profile", priority: "medium" },
    { title: "Add your first task", priority: "high" },
    { title: "Explore the app", priority: "low" },
  ];

  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email, hashedPassword },
        select: { id: true, name: true, email: true },
      });

      await tx.task.createMany({
        data: welcomeTaskData.map((task) => ({
          ...task,
          userId: user.id,
        })),
      });

      const welcomeTasks = await tx.task.findMany({
        where: {
          userId: user.id,
          title: { in: welcomeTaskData.map((task) => task.title) },
        },
        select: {
          id: true,
          title: true,
          priority: true,
          isCompleted: true,
        },
      });

      return { user, welcomeTasks };
    });

    const csrfToken = setJwtCookie(req, res, result.user);

    return res.status(201).json({
      name: result.user.name,
      email: result.user.email,
      csrfToken,
      user: result.user,
      welcomeTasks: result.welcomeTasks,
      transactionStatus: "success",
    });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(400).json({
        error: "Email already registered",
      });
    }

    return next(err);
  }
}

async function logon(req, res, next) {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(401).json({
      error: "Invalid email or password",
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    const goodCredentials =
      user && (await comparePassword(password, user.hashedPassword));

    if (!goodCredentials) {
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    const csrfToken = setJwtCookie(req, res, user);

    return res.status(200).json({
      name: user.name,
      email: user.email,
      csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

function logoff(req, res) {
  res.clearCookie("jwt", cookieFlags(req));
  return res.sendStatus(200);
}

module.exports = { register, logon, logoff };
