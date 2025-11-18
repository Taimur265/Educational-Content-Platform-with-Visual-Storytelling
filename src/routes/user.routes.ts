import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../server';
import { asyncHandler, NotFoundError, ForbiddenError } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Get user profile
router.get('/profile', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      organizationId: true,
      subscriptionTier: true,
      subscriptionEnd: true,
      gradeLevel: true,
      subjects: true,
      profileImageUrl: true,
      createdAt: true,
      lastLoginAt: true,
      organization: {
        select: {
          id: true,
          name: true,
          type: true,
        },
      },
      _count: {
        select: {
          videos: true,
          assessments: true,
          templates: true,
        },
      },
    },
  });

  res.json({ user });
}));

// Update user profile
router.patch('/profile', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const schema = z.object({
    firstName: z.string().min(1).optional(),
    lastName: z.string().min(1).optional(),
    gradeLevel: z.array(z.string()).optional(),
    subjects: z.array(z.string()).optional(),
    profileImageUrl: z.string().url().optional(),
  });

  const data = schema.parse(req.body);

  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      gradeLevel: true,
      subjects: true,
      profileImageUrl: true,
    },
  });

  res.json({
    message: 'Profile updated successfully',
    user,
  });
}));

// Get user usage statistics
router.get('/usage', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { startDate, endDate } = req.query;

  const where: any = { userId: req.user!.id };

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate as string);
    if (endDate) where.createdAt.lte = new Date(endDate as string);
  }

  // Get counts by action
  const usageByAction = await prisma.usageRecord.groupBy({
    by: ['action'],
    where,
    _count: { action: true },
  });

  // Get total videos created
  const videoCount = await prisma.video.count({
    where: { userId: req.user!.id },
  });

  // Get videos by status
  const videosByStatus = await prisma.video.groupBy({
    by: ['status'],
    where: { userId: req.user!.id },
    _count: { status: true },
  });

  // Get recent activity
  const recentActivity = await prisma.usageRecord.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      action: true,
      resourceType: true,
      createdAt: true,
    },
  });

  res.json({
    usage: {
      byAction: usageByAction.reduce((acc: any, item) => {
        acc[item.action] = item._count.action;
        return acc;
      }, {}),
      videos: {
        total: videoCount,
        byStatus: videosByStatus.reduce((acc: any, item) => {
          acc[item.status] = item._count.status;
          return acc;
        }, {}),
      },
      recentActivity,
    },
  });
}));

// Get subscription info
router.get('/subscription', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      subscriptionTier: true,
      subscriptionEnd: true,
      organization: {
        select: {
          maxVideosPerMonth: true,
          features: true,
        },
      },
    },
  });

  // Get current month usage
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const videosThisMonth = await prisma.video.count({
    where: {
      userId: req.user!.id,
      createdAt: { gte: startOfMonth },
    },
  });

  // Define tier limits
  const tierLimits: Record<string, any> = {
    FREE: { videosPerMonth: 3, maxDuration: 120, features: ['basic_templates'] },
    BASIC: { videosPerMonth: 20, maxDuration: 300, features: ['basic_templates', 'lms_integration'] },
    PROFESSIONAL: { videosPerMonth: 100, maxDuration: 600, features: ['all_templates', 'lms_integration', 'analytics', 'assessment_generation'] },
    INSTITUTION: { videosPerMonth: 500, maxDuration: 600, features: ['all'] },
    ENTERPRISE: { videosPerMonth: -1, maxDuration: 600, features: ['all'] },
  };

  const tier = user?.subscriptionTier || 'FREE';
  const limits = tierLimits[tier];

  res.json({
    subscription: {
      tier,
      expiresAt: user?.subscriptionEnd,
      limits,
      usage: {
        videosThisMonth,
        videosRemaining: limits.videosPerMonth === -1 ? 'unlimited' : Math.max(0, limits.videosPerMonth - videosThisMonth),
      },
      organizationFeatures: user?.organization?.features,
    },
  });
}));

// Admin: Get all users
router.get('/', authenticate, authorize('ADMIN', 'DISTRICT_ADMIN'), asyncHandler(async (req: Request, res: Response) => {
  const { organizationId, role, search, page = '1', limit = '50' } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  const where: any = {};

  // District admins can only see users in their organization
  if (req.user!.role === 'DISTRICT_ADMIN') {
    where.organizationId = req.user!.organizationId;
  } else if (organizationId) {
    where.organizationId = organizationId;
  }

  if (role) where.role = role;

  if (search) {
    where.OR = [
      { email: { contains: search as string, mode: 'insensitive' } },
      { firstName: { contains: search as string, mode: 'insensitive' } },
      { lastName: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        subscriptionTier: true,
        createdAt: true,
        lastLoginAt: true,
        _count: {
          select: { videos: true },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  res.json({
    users,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
}));

// Admin: Get user by ID
router.get('/:id', authenticate, authorize('ADMIN', 'DISTRICT_ADMIN'), asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      organizationId: true,
      subscriptionTier: true,
      subscriptionEnd: true,
      gradeLevel: true,
      subjects: true,
      createdAt: true,
      lastLoginAt: true,
      organization: {
        select: {
          id: true,
          name: true,
          type: true,
        },
      },
      _count: {
        select: {
          videos: true,
          assessments: true,
        },
      },
    },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  // District admins can only view users in their organization
  if (req.user!.role === 'DISTRICT_ADMIN' && user.organizationId !== req.user!.organizationId) {
    throw new ForbiddenError('You do not have permission to view this user');
  }

  res.json({ user });
}));

// Admin: Update user
router.patch('/:id', authenticate, authorize('ADMIN', 'DISTRICT_ADMIN'), asyncHandler(async (req: Request, res: Response) => {
  const schema = z.object({
    role: z.enum(['TEACHER', 'ADMIN', 'STUDENT', 'PUBLISHER', 'DISTRICT_ADMIN']).optional(),
    subscriptionTier: z.enum(['FREE', 'BASIC', 'PROFESSIONAL', 'INSTITUTION', 'ENTERPRISE']).optional(),
    subscriptionEnd: z.string().datetime().optional(),
    organizationId: z.string().optional(),
  });

  const data = schema.parse(req.body);

  const existingUser = await prisma.user.findUnique({
    where: { id: req.params.id },
  });

  if (!existingUser) {
    throw new NotFoundError('User not found');
  }

  // District admins can only modify users in their organization
  if (req.user!.role === 'DISTRICT_ADMIN') {
    if (existingUser.organizationId !== req.user!.organizationId) {
      throw new ForbiddenError('You do not have permission to modify this user');
    }
    // District admins cannot change organization or create other admins
    delete data.organizationId;
    if (data.role === 'ADMIN') {
      throw new ForbiddenError('District admins cannot create system admins');
    }
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: {
      ...data,
      subscriptionEnd: data.subscriptionEnd ? new Date(data.subscriptionEnd) : undefined,
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      subscriptionTier: true,
      subscriptionEnd: true,
    },
  });

  res.json({
    message: 'User updated successfully',
    user,
  });
}));

export default router;
