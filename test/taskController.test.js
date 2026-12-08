
require("dotenv").config();
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const prisma = require("../db/prisma");
const httpMocks = require("node-mocks-http");
const EventEmitter = require("events").EventEmitter;

const {
  index,
  show,
  create,
  update,
  deleteTask,
} = require("../controllers/taskController");

const waitForRouteHandlerCompletion = require("./waitForRouteHandlerCompletion");

// Useful globals
let user1 = null;
let user2 = null;
let saveRes = null;
let saveData = null;
let saveTaskId = null;

beforeAll(async () => {
  await prisma.task.deleteMany();
  await prisma.user.deleteMany();

  user1 = await prisma.user.create({
    data: {
      name: "Bob",
      email: "bob@example.com",
      hashedPassword: "nonsense",
    },
  });

  user2 = await prisma.user.create({
    data: {
      name: "Alice",
      email: "alice@example.com",
      hashedPassword: "nonsense",
    },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

// Tests 14–19: Task creation
describe("Task creation", () => {
  it("14. throws an error when no user is authenticated", async () => {
    expect.assertions(1);

    const req = httpMocks.createRequest({
      method: "POST",
      body: { title: "Test task" },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    try {
      await waitForRouteHandlerCompletion(create, req, res);
    } catch (error) {
      expect(error).toBeInstanceOf(TypeError);
    }
  });

  it("15. returns an error for a nonexistent user", async () => {
    expect.assertions(1);

    const req = httpMocks.createRequest({
      method: "POST",
      body: { title: "Test task" },
      user: { id: 999999 },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    try {
      await waitForRouteHandlerCompletion(create, req, res);
    } catch (error) {
      expect(error.code).toBe("P2003");
    }
  });

  it("16. creates a task for user1", async () => {
    const req = httpMocks.createRequest({
      method: "POST",
      body: { title: "User1 task" },
      user: { id: user1.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(create, req, res);

    saveRes = res;
    saveData = res._getJSONData();
    saveTaskId = saveData.id;

    expect(res.statusCode).toBe(201);
  });

  it("17. returns the correct task title", () => {
    expect(saveData.title).toBe("User1 task");
  });

  it("18. defaults isCompleted to false", () => {
    expect(saveData.isCompleted).toBe(false);
  });

  it("19. does not return the userId", () => {
    expect(saveData.userId).toBeUndefined();
  });
});

// Tests 20–25: Task listing
describe("Task listing", () => {
  it("20. returns an error when no user is authenticated", async () => {
    expect.assertions(1);

    const req = httpMocks.createRequest({
      method: "GET",
      query: {},
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    try {
      await waitForRouteHandlerCompletion(index, req, res);
    } catch (error) {
      expect(error).toBeInstanceOf(TypeError);
    }
  });

  it("21. returns a successful response for user1", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
      query: {},
      user: { id: user1.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(index, req, res);

    saveRes = res;
    saveData = res._getJSONData();

    expect(res.statusCode).toBe(200);
  });

  it("22. returns an array containing one task", () => {
    expect(saveData.tasks).toHaveLength(1);
  });

  it("23. returns the correct task title", () => {
    expect(saveData.tasks[0].title).toBe("User1 task");
  });

  it("24. does not return the userId", () => {
    expect(saveData.tasks[0].userId).toBeUndefined();
  });

  it("25. does not return user1's tasks to user2", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
      query: {},
      user: { id: user2.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(index, req, res);

    saveRes = res;
    saveData = res._getJSONData();

    expect(saveData.tasks).toHaveLength(0);
  });
});

// Tests 26–27: Showing a task
describe("Showing a task", () => {
  it("26. allows user1 to retrieve their task", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
      params: { id: saveTaskId },
      user: { id: user1.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(show, req, res);

    expect(res.statusCode).toBe(200);
  });

  it("27. prevents user2 from retrieving user1's task", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
      params: { id: saveTaskId },
      user: { id: user2.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(show, req, res);

    expect(res.statusCode).toBe(404);
  });
});

// Tests 28–29: Updating a task
describe("Updating a task", () => {
  it("28. allows user1 to update their task", async () => {
    const req = httpMocks.createRequest({
      method: "PATCH",
      params: { id: saveTaskId },
      body: { isCompleted: true },
      user: { id: user1.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(update, req, res);

    expect(res.statusCode).toBe(200);
  });

  it("29. prevents user2 from updating user1's task", async () => {
    const req = httpMocks.createRequest({
      method: "PATCH",
      params: { id: saveTaskId },
      body: { isCompleted: false },
      user: { id: user2.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(update, req, res);

    expect(res.statusCode).toBe(404);
  });
});

// Tests 30–32: Deleting a task
describe("Deleting a task", () => {
  it("30. prevents user2 from deleting user1's task", async () => {
    const req = httpMocks.createRequest({
      method: "DELETE",
      params: { id: saveTaskId },
      user: { id: user2.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(deleteTask, req, res);

    expect(res.statusCode).toBe(404);
  });

  it("31. allows user1 to delete their task", async () => {
    const req = httpMocks.createRequest({
      method: "DELETE",
      params: { id: saveTaskId },
      user: { id: user1.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(deleteTask, req, res);

    expect(res.statusCode).toBe(200);
  });

  it("32. returns 404 when user1 tries to retrieve the deleted task", async () => {
    const req = httpMocks.createRequest({
      method: "GET",
      params: { id: saveTaskId },
      user: { id: user1.id },
    });

    const res = httpMocks.createResponse({
      eventEmitter: EventEmitter,
    });

    await waitForRouteHandlerCompletion(show, req, res);

    expect(res.statusCode).toBe(404);
  });
});
