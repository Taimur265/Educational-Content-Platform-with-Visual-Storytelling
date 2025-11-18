import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../server';
import { asyncHandler, NotFoundError, ForbiddenError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { AssessmentGenerator } from '../engines/assessmentGenerator.engine';

const router = Router();

// Validation schemas
const questionSchema = z.object({
  type: z.enum(['multiple_choice', 'short_answer', 'true_false', 'fill_blank', 'discussion']),
  question: z.string(),
  options: z.array(z.string()).optional(),
  correctAnswer: z.union([z.string(), z.array(z.string())]).optional(),
  points: z.number().default(1),
  explanation: z.string().optional(),
  bloomsLevel: z.enum(['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create']).optional(),
});

const createAssessmentSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  type: z.enum(['FORMATIVE', 'SUMMATIVE', 'DIAGNOSTIC', 'PRACTICE']),
  videoId: z.string().optional(),
  questions: z.array(questionSchema).min(1, 'At least one question required'),
  standardIds: z.array(z.string()).optional(),
  timeLimit: z.number().optional(),
  passingScore: z.number().min(0).max(100).default(70),
  shuffleQuestions: z.boolean().default(false),
  showFeedback: z.boolean().default(true),
});

// Get user's assessments
router.get('/', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { videoId, type, page = '1', limit = '20' } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  const where: any = { userId: req.user!.id };

  if (videoId) where.videoId = videoId;
  if (type) where.type = type;

  const [assessments, total] = await Promise.all([
    prisma.assessment.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        video: {
          select: {
            id: true,
            title: true,
          },
        },
        standards: {
          select: {
            id: true,
            code: true,
            title: true,
          },
        },
      },
    }),
    prisma.assessment.count({ where }),
  ]);

  res.json({
    assessments,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
}));

// Get single assessment
router.get('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const assessment = await prisma.assessment.findUnique({
    where: { id: req.params.id },
    include: {
      video: {
        select: {
          id: true,
          title: true,
          topic: true,
        },
      },
      standards: true,
    },
  });

  if (!assessment) {
    throw new NotFoundError('Assessment not found');
  }

  if (assessment.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have access to this assessment');
  }

  res.json({ assessment });
}));

// Create assessment
router.post('/', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const data = createAssessmentSchema.parse(req.body);

  const assessment = await prisma.assessment.create({
    data: {
      userId: req.user!.id,
      title: data.title,
      type: data.type,
      videoId: data.videoId,
      questions: data.questions,
      timeLimit: data.timeLimit,
      passingScore: data.passingScore,
      shuffleQuestions: data.shuffleQuestions,
      showFeedback: data.showFeedback,
      standards: data.standardIds ? {
        connect: data.standardIds.map(id => ({ id })),
      } : undefined,
    },
    include: {
      video: {
        select: {
          id: true,
          title: true,
        },
      },
      standards: {
        select: {
          id: true,
          code: true,
          title: true,
        },
      },
    },
  });

  // Log usage
  await prisma.usageRecord.create({
    data: {
      userId: req.user!.id,
      action: 'ASSESSMENT_CREATED',
      resourceType: 'assessment',
      resourceId: assessment.id,
    },
  });

  res.status(201).json({
    message: 'Assessment created successfully',
    assessment,
  });
}));

// Generate assessment from video
router.post('/generate', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { videoId, type, questionCount = 5, questionTypes } = req.body;

  if (!videoId) {
    throw new ForbiddenError('Video ID is required');
  }

  const video = await prisma.video.findUnique({
    where: { id: videoId },
    include: { standards: true },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have access to this video');
  }

  // Generate assessment questions
  const generator = new AssessmentGenerator();
  const questions = await generator.generateQuestions({
    topic: video.topic,
    subject: video.subject,
    gradeLevel: video.gradeLevel,
    learningObjectives: video.learningObjectives,
    difficulty: video.difficulty,
    questionCount,
    questionTypes: questionTypes || ['multiple_choice', 'short_answer', 'true_false'],
  });

  // Create assessment
  const assessment = await prisma.assessment.create({
    data: {
      userId: req.user!.id,
      videoId,
      title: `Assessment: ${video.title}`,
      type: type || 'FORMATIVE',
      questions,
      standards: {
        connect: video.standards.map(s => ({ id: s.id })),
      },
    },
    include: {
      video: {
        select: {
          id: true,
          title: true,
        },
      },
      standards: {
        select: {
          id: true,
          code: true,
          title: true,
        },
      },
    },
  });

  res.status(201).json({
    message: 'Assessment generated successfully',
    assessment,
  });
}));

// Update assessment
router.patch('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const assessment = await prisma.assessment.findUnique({
    where: { id: req.params.id },
  });

  if (!assessment) {
    throw new NotFoundError('Assessment not found');
  }

  if (assessment.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to update this assessment');
  }

  const updatedAssessment = await prisma.assessment.update({
    where: { id: req.params.id },
    data: req.body,
    include: {
      video: {
        select: {
          id: true,
          title: true,
        },
      },
      standards: {
        select: {
          id: true,
          code: true,
          title: true,
        },
      },
    },
  });

  res.json({
    message: 'Assessment updated successfully',
    assessment: updatedAssessment,
  });
}));

// Delete assessment
router.delete('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const assessment = await prisma.assessment.findUnique({
    where: { id: req.params.id },
  });

  if (!assessment) {
    throw new NotFoundError('Assessment not found');
  }

  if (assessment.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to delete this assessment');
  }

  await prisma.assessment.delete({
    where: { id: req.params.id },
  });

  res.json({ message: 'Assessment deleted successfully' });
}));

// Export assessment to external platform
router.post('/:id/export', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { format } = req.body; // 'kahoot', 'quizizz', 'qti', 'csv'

  const assessment = await prisma.assessment.findUnique({
    where: { id: req.params.id },
  });

  if (!assessment) {
    throw new NotFoundError('Assessment not found');
  }

  if (assessment.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have access to this assessment');
  }

  const generator = new AssessmentGenerator();
  const exported = await generator.exportAssessment(assessment, format || 'csv');

  res.json({
    message: 'Assessment exported successfully',
    export: exported,
  });
}));

export default router;
