
const { userSchema } = require("../validation/userSchema");
const { taskSchema, patchTaskSchema } = require("../validation/taskSchema");

describe("User validation", () => {
  it("1. rejects a trivial password", () => {
    const { error } = userSchema.validate(
      {
        email: "test@example.com",
        name: "Arthur",
        password: "password",
      },
      { abortEarly: false },
    );

    expect(
      error.details.find((detail) => detail.context.key == "password"),
    ).toBeDefined();
  });

  it("2. requires an email", () => {
    const { error } = userSchema.validate({
      name: "Arthur",
      password: "Password1!",
    });

    expect(error).toBeDefined();
  });

  it("3. rejects an invalid email", () => {
    const { error } = userSchema.validate({
      email: "not-an-email",
      name: "Arthur",
      password: "Password1!",
    });

    expect(error).toBeDefined();
  });

  it("4. requires a password", () => {
    const { error } = userSchema.validate({
      email: "test@example.com",
      name: "Arthur",
    });

    expect(error).toBeDefined();
  });

  it("5. requires a name", () => {
    const { error } = userSchema.validate({
      email: "test@example.com",
      password: "Password1!",
    });

    expect(error).toBeDefined();
  });

  it("6. accepts a name between 3 and 30 characters", () => {
    const validNames = ["Bob", "A".repeat(30)];
    const invalidNames = ["AB", "A".repeat(31)];

    validNames.forEach((name) => {
      const { error } = userSchema.validate({
        email: "test@example.com",
        name,
        password: "Password1!",
      });

      expect(error).toBeUndefined();
    });

    invalidNames.forEach((name) => {
      const { error } = userSchema.validate({
        email: "test@example.com",
        name,
        password: "Password1!",
      });

      expect(error).toBeDefined();
    });
  });

  it("7. accepts a valid user", () => {
    const { error } = userSchema.validate({
      email: "test@example.com",
      name: "Arthur",
      password: "Password1!",
    });

    expect(error).toBeFalsy();
  });
});

describe("Task validation", () => {
  it("8. requires a task title", () => {
    const { error } = taskSchema.validate({});

    expect(error).toBeDefined();
  });

  it("9. requires isCompleted to be a valid boolean when provided", () => {
    const { error } = taskSchema.validate({
      title: "Test task",
      isCompleted: "yes",
    });

    expect(error).toBeDefined();
  });

  it("10. defaults isCompleted to false when omitted", () => {
    const { value } = taskSchema.validate({
      title: "Test task",
    });

    expect(value.isCompleted).toBe(false);
  });

  it("11. accepts isCompleted as true", () => {
    const { error, value } = taskSchema.validate({
      title: "Test task",
      isCompleted: true,
    });

    expect(error).toBeUndefined();
    expect(value.isCompleted).toBe(true);
  });

  it("12. does not require a title in patchTaskSchema", () => {
    const { error } = patchTaskSchema.validate({
      isCompleted: true,
    });

    expect(error).toBeUndefined();
  });

  it("13. leaves isCompleted undefined when omitted in patchTaskSchema", () => {
    const { value } = patchTaskSchema.validate({
      priority: "high",
    });

    expect(value.isCompleted).toBeUndefined();
  });
});

