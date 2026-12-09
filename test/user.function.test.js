
require("dotenv").config();

const request = require("supertest");

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const prisma = require("../db/prisma");

let agent;
let saveRes;
let csrfToken;

const { app, server } = require("../app");

beforeAll(async () => {
  await prisma.task.deleteMany();
  await prisma.user.deleteMany();

  agent = request.agent(app);
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

describe("User authentication with Supertest", () => {
  it("46. registers a new user", async () => {
    saveRes = await agent
      .post("/api/users/register")
      .set("X-Recaptcha-Test", process.env.RECAPTCHA_BYPASS)
      .send({
        name: "John Deere",
        email: "jdeere@example.com",
        password: "Pa$$word20",
      });

    expect(saveRes.status).toBe(201);
  });

  it("47. returns the registered user's name", () => {
    expect(saveRes.body.user.name).toBe("John Deere");
  });

  it("48. returns a CSRF token after registration", () => {
    expect(saveRes.body.csrfToken).toBeDefined();
  });

  it("49. logs in the registered user", async () => {
    saveRes = await agent.post("/api/users/logon").send({
      email: "jdeere@example.com",
      password: "Pa$$word20",
    });

    csrfToken = saveRes.body.csrfToken;

    expect(saveRes.status).toBe(200);
  });

  it("50. allows an authenticated user to access their tasks", async () => {
    saveRes = await agent.get("/api/tasks");

    expect(saveRes.status).not.toBe(401);
  });

  it("51. logs off the authenticated user", async () => {
    saveRes = await agent
      .post("/api/users/logoff")
      .set("X-CSRF-TOKEN", csrfToken);

    expect(saveRes.status).toBe(200);
  });

  it("52. prevents access to tasks after logging off", async () => {
    saveRes = await agent.get("/api/tasks");

    expect(saveRes.status).toBe(401);
  });
});

