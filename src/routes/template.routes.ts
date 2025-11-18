import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../server';
import { asyncHandler, NotFoundError, ForbiddenError } from '../middleware/errorHandler';
import { authenticate, optionalAuth } from '../middleware/auth';

const router = Router();

// Validation schemas
const createTemplateSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().min(1, 'Description is required'),
  category: z.string().min(1, 'Category is required'),
  subject: z.string().min(1, 'Subject is required'),
  gradeLevel: z.string().min(1, 'Grade level is required'),
  structure: z.object({
    sections: z.array(z.object({
      type: z.string(),
      duration: z.number(),
      description: z.string(),
    })),
  }),
  visualPresets: z.object({
    style: z.string(),
    colorScheme: z.string().optional(),
    animationType: z.string().optional(),
  }),
  narrationPresets: z.object({
    pace: z.string(),
    tone: z.string(),
    includesPauses: z.boolean().optional(),
  }),
  isPublic: z.boolean().default(false),
});

// Get public templates (with optional auth for personalization)
router.get('/public', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const { category, subject, gradeLevel, search, page = '1', limit = '20' } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  const where: any = { isPublic: true };

  if (category) where.category = category;
  if (subject) where.subject = subject;
  if (gradeLevel) where.gradeLevel = gradeLevel;
  if (search) {
    where.OR = [
      { name: { contains: search as string, mode: 'insensitive' } },
      { description: { contains: search as string, mode: 'insensitive' } },
    ];
  }

  const [templates, total] = await Promise.all([
    prisma.template.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: [{ usageCount: 'desc' }, { rating: 'desc' }],
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        subject: true,
        gradeLevel: true,
        usageCount: true,
        rating: true,
        createdAt: true,
      },
    }),
    prisma.template.count({ where }),
  ]);

  res.json({
    templates,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
}));

// Get user's templates
router.get('/my', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const templates = await prisma.template.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });

  res.json({ templates });
}));

// Get single template
router.get('/:id', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const template = await prisma.template.findUnique({
    where: { id: req.params.id },
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  if (!template) {
    throw new NotFoundError('Template not found');
  }

  // Check access
  if (!template.isPublic && template.userId !== req.user?.id) {
    throw new ForbiddenError('You do not have access to this template');
  }

  res.json({ template });
}));

// Create template
router.post('/', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const data = createTemplateSchema.parse(req.body);

  const template = await prisma.template.create({
    data: {
      ...data,
      userId: req.user!.id,
    },
  });

  res.status(201).json({
    message: 'Template created successfully',
    template,
  });
}));

// Update template
router.patch('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const template = await prisma.template.findUnique({
    where: { id: req.params.id },
  });

  if (!template) {
    throw new NotFoundError('Template not found');
  }

  if (template.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to update this template');
  }

  const updatedTemplate = await prisma.template.update({
    where: { id: req.params.id },
    data: req.body,
  });

  res.json({
    message: 'Template updated successfully',
    template: updatedTemplate,
  });
}));

// Delete template
router.delete('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const template = await prisma.template.findUnique({
    where: { id: req.params.id },
  });

  if (!template) {
    throw new NotFoundError('Template not found');
  }

  if (template.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to delete this template');
  }

  await prisma.template.delete({
    where: { id: req.params.id },
  });

  res.json({ message: 'Template deleted successfully' });
}));

// Use template (increment usage count and log)
router.post('/:id/use', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const template = await prisma.template.findUnique({
    where: { id: req.params.id },
  });

  if (!template) {
    throw new NotFoundError('Template not found');
  }

  // Increment usage count
  await prisma.template.update({
    where: { id: req.params.id },
    data: { usageCount: { increment: 1 } },
  });

  // Log usage
  await prisma.usageRecord.create({
    data: {
      userId: req.user!.id,
      action: 'TEMPLATE_USED',
      resourceType: 'template',
      resourceId: template.id,
    },
  });

  res.json({
    message: 'Template usage logged',
    template,
  });
}));

// Get quick-start templates by topic
router.get('/quick-start/:topic', optionalAuth, asyncHandler(async (req: Request, res: Response) => {
  const { topic } = req.params;
  const { gradeLevel } = req.query;

  const where: any = {
    isPublic: true,
    category: 'quick-start',
    OR: [
      { name: { contains: topic, mode: 'insensitive' } },
      { description: { contains: topic, mode: 'insensitive' } },
    ],
  };

  if (gradeLevel) {
    where.gradeLevel = gradeLevel;
  }

  const templates = await prisma.template.findMany({
    where,
    orderBy: { usageCount: 'desc' },
    take: 10,
    select: {
      id: true,
      name: true,
      description: true,
      subject: true,
      gradeLevel: true,
      structure: true,
      usageCount: true,
    },
  });

  res.json({ templates });
}));

export default router;
