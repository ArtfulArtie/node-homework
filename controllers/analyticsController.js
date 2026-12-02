
const prisma = require("../db/prisma");

exports.getUserAnalytics = async (req, res, next) => {
  try {
    const userId = Number(req.params.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: "Invalid user ID" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const taskStats = await prisma.task.groupBy({
      by: ["isCompleted"],
      where: { userId },
      _count: { id: true },
    });

    const recentTasks = await prisma.task.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        priority: true,
        isCompleted: true,
        createdAt: true,
        User: {
          select: { name: true },
        },
      },
    });

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const weeklyProgress = await prisma.task.groupBy({
      by: ["createdAt"],
      where: {
        userId,
        createdAt: { gte: sevenDaysAgo },
      },
      _count: { id: true },
    });

    return res.json({
      taskStats,
      recentTasks,
      weeklyProgress,
    });
  } catch (error) {
    next(error);
  }
};

exports.getUsersWithStats = async (req, res, next) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 10, 1),
      100
    );
    const skip = (page - 1) * limit;

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          Task: {
            where: { isCompleted: false },
            select: { id: true },
            take: 5,
          },
          _count: {
            select: { Task: true },
          },
        },
      }),
      prisma.user.count(),
    ]);

    const pages = Math.ceil(total / limit);

    return res.json({
      users,
      pagination: {
        page,
        limit,
        total,
        pages,
        hasNext: page < pages,
        hasPrev: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.searchTasks = async (req, res, next) => {
  try {
    const query = req.query.q;

    if (typeof query !== "string" || query.trim().length < 2) {
      return res
        .status(400)
        .json({ error: "Search query must be at least 2 characters long" });
    }

    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 20, 1),
      100
    );
    const search = query.trim();

    const results = await prisma.$queryRaw`
      SELECT
        t.id,
        t.title,
        t.is_completed AS "isCompleted",
        t.created_at AS "createdAt",
        t.user_id AS "userId",
        u.name AS "user_name"
      FROM tasks t
      JOIN users u ON u.id = t.user_id
      WHERE t.title ILIKE ${`%${search}%`}
         OR u.name ILIKE ${`%${search}%`}
      ORDER BY
        CASE
          WHEN t.title ILIKE ${search} THEN 1
          WHEN t.title ILIKE ${`${search}%`} THEN 2
          ELSE 3
        END,
        t.created_at DESC
      LIMIT ${limit}
    `;

    return res.json({
      results,
      query: search,
      count: results.length,
    });
  } catch (error) {
    next(error);
  }
};
