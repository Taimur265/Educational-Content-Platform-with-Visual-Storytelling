import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../server';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';
import { authenticate, authorize, optionalAuth } from '../middleware/auth';

const router = Router();

// Search standards
router.get('/search', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const { query, framework, subject, gradeLevel, page = '1', limit = '50' } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  const where: any = {};

  if (framework) where.framework = framework;
  if (subject) where.subject = subject;
  if (gradeLevel) where.gradeLevel = gradeLevel;

  if (query) {
    where.OR = [
      { code: { contains: query as string, mode: 'insensitive' } },
      { title: { contains: query as string, mode: 'insensitive' } },
      { description: { contains: query as string, mode: 'insensitive' } },
    ];
  }

  const [standards, total] = await Promise.all([
    prisma.standard.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: [{ framework: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        framework: true,
        subject: true,
        gradeLevel: true,
        domain: true,
      },
    }),
    prisma.standard.count({ where }),
  ]);

  res.json({
    standards,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
}));

// Get standards by framework
router.get('/framework/:framework', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const { framework } = req.params;
  const { subject, gradeLevel } = req.query;

  const where: any = { framework: framework.toUpperCase() };

  if (subject) where.subject = subject;
  if (gradeLevel) where.gradeLevel = gradeLevel;

  const standards = await prisma.standard.findMany({
    where,
    orderBy: { code: 'asc' },
    select: {
      id: true,
      code: true,
      title: true,
      description: true,
      subject: true,
      gradeLevel: true,
      domain: true,
      cluster: true,
    },
  });

  // Group by domain
  const grouped = standards.reduce((acc: any, standard) => {
    const domain = standard.domain || 'General';
    if (!acc[domain]) {
      acc[domain] = [];
    }
    acc[domain].push(standard);
    return acc;
  }, {});

  res.json({ standards: grouped });
}));

// Get single standard with children
router.get('/:id', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const standard = await prisma.standard.findUnique({
    where: { id: req.params.id },
    include: {
      parent: {
        select: {
          id: true,
          code: true,
          title: true,
        },
      },
      children: {
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
        },
      },
    },
  });

  if (!standard) {
    throw new NotFoundError('Standard not found');
  }

  res.json({ standard });
}));

// Get standards by code
router.get('/code/:code', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const standard = await prisma.standard.findUnique({
    where: { code: req.params.code },
    include: {
      parent: {
        select: {
          id: true,
          code: true,
          title: true,
        },
      },
      children: {
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
        },
      },
    },
  });

  if (!standard) {
    throw new NotFoundError('Standard not found');
  }

  res.json({ standard });
}));

// Get available subjects for a framework
router.get('/framework/:framework/subjects', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const { framework } = req.params;

  const subjects = await prisma.standard.findMany({
    where: { framework: framework.toUpperCase() as any },
    distinct: ['subject'],
    select: { subject: true },
  });

  res.json({ subjects: subjects.map(s => s.subject) });
}));

// Get available grade levels for a framework and subject
router.get('/framework/:framework/grades', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const { framework } = req.params;
  const { subject } = req.query;

  const where: any = { framework: framework.toUpperCase() };
  if (subject) where.subject = subject;

  const grades = await prisma.standard.findMany({
    where,
    distinct: ['gradeLevel'],
    select: { gradeLevel: true },
  });

  res.json({ grades: grades.map(g => g.gradeLevel) });
}));

// Admin: Create standard
router.post('/', authenticate, authorize('ADMIN'), asyncHandler(async (req: Request, res: Response) => {
  const schema = z.object({
    code: z.string(),
    title: z.string(),
    description: z.string(),
    framework: z.enum(['COMMON_CORE', 'NGSS', 'STATE_STANDARD', 'AP', 'IB', 'PROFESSIONAL_CERT', 'CUSTOM']),
    subject: z.string(),
    gradeLevel: z.string(),
    domain: z.string().optional(),
    cluster: z.string().optional(),
    parentId: z.string().optional(),
  });

  const data = schema.parse(req.body);

  const standard = await prisma.standard.create({
    data,
  });

  res.status(201).json({
    message: 'Standard created successfully',
    standard,
  });
}));

// Admin: Bulk import standards
router.post('/import', authenticate, authorize('ADMIN'), asyncHandler(async (req: Request, res: Response) => {
  const { standards } = req.body;

  if (!Array.isArray(standards)) {
    throw new NotFoundError('Standards array required');
  }

  const created = await prisma.standard.createMany({
    data: standards,
    skipDuplicates: true,
  });

  res.status(201).json({
    message: `${created.count} standards imported successfully`,
    count: created.count,
  });
}));

// Get domains for a subject and grade
router.get('/domains/:subject/:gradeLevel', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const { subject, gradeLevel } = req.params;

  const domains = await prisma.standard.findMany({
    where: {
      subject,
      gradeLevel,
    },
    distinct: ['domain'],
    select: { domain: true },
  });

  res.json({ domains: domains.map(d => d.domain).filter(Boolean) });
}));

export default router;
