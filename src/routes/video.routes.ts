import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../server';
import { asyncHandler, NotFoundError, ValidationError, ForbiddenError } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { VideoGenerationService } from '../services/videoGeneration.service';
import { CurriculumAlignmentEngine } from '../engines/curriculumAlignment.engine';
import { ContentOrchestrator } from '../engines/contentOrchestrator.engine';

const router = Router();

// Validation schemas
const createVideoSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  subject: z.string().min(1, 'Subject is required'),
  gradeLevel: z.string().min(1, 'Grade level is required'),
  topic: z.string().min(1, 'Topic is required'),
  learningObjectives: z.array(z.string()).min(1, 'At least one learning objective required'),
  visualStyle: z.string().default('educational'),
  narrationStyle: z.string().default('professional'),
  duration: z.number().min(30).max(600).default(180),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'MIXED']).default('INTERMEDIATE'),
  standardCodes: z.array(z.string()).optional(),
  sourceContent: z.string().optional(), // Pasted lesson plan or textbook content
  templateId: z.string().optional(),
});

const updateVideoSchema = createVideoSchema.partial();

// Get all videos for user
router.get('/', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { subject, gradeLevel, status, page = '1', limit = '20' } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  const where: any = { userId: req.user!.id };

  if (subject) where.subject = subject;
  if (gradeLevel) where.gradeLevel = gradeLevel;
  if (status) where.status = status;

  const [videos, total] = await Promise.all([
    prisma.video.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: { createdAt: 'desc' },
      include: {
        standards: {
          select: {
            id: true,
            code: true,
            title: true,
          },
        },
        _count: {
          select: { assessments: true },
        },
      },
    }),
    prisma.video.count({ where }),
  ]);

  res.json({
    videos,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
}));

// Get single video
router.get('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const video = await prisma.video.findUnique({
    where: { id: req.params.id },
    include: {
      standards: true,
      assessments: {
        select: {
          id: true,
          title: true,
          type: true,
        },
      },
      lmsPublications: {
        include: {
          connection: {
            select: {
              platform: true,
            },
          },
        },
      },
    },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  // Check ownership
  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have access to this video');
  }

  res.json({ video });
}));

// Create new video
router.post('/', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const data = createVideoSchema.parse(req.body);

  // Align with curriculum standards
  const alignmentEngine = new CurriculumAlignmentEngine();
  const alignedStandards = await alignmentEngine.alignContent({
    subject: data.subject,
    gradeLevel: data.gradeLevel,
    topic: data.topic,
    learningObjectives: data.learningObjectives,
    standardCodes: data.standardCodes,
  });

  // Create video record
  const video = await prisma.video.create({
    data: {
      userId: req.user!.id,
      title: data.title,
      description: data.description,
      subject: data.subject,
      gradeLevel: data.gradeLevel,
      topic: data.topic,
      learningObjectives: data.learningObjectives,
      visualStyle: data.visualStyle,
      narrationStyle: data.narrationStyle,
      duration: data.duration,
      difficulty: data.difficulty,
      standards: {
        connect: alignedStandards.map(s => ({ id: s.id })),
      },
      status: 'DRAFT',
    },
    include: {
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
      action: 'VIDEO_CREATED',
      resourceType: 'video',
      resourceId: video.id,
    },
  });

  res.status(201).json({
    message: 'Video created successfully',
    video,
  });
}));

// Update video
router.patch('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const data = updateVideoSchema.parse(req.body);

  const video = await prisma.video.findUnique({
    where: { id: req.params.id },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to update this video');
  }

  const updatedVideo = await prisma.video.update({
    where: { id: req.params.id },
    data,
    include: {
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
    message: 'Video updated successfully',
    video: updatedVideo,
  });
}));

// Generate video content
router.post('/:id/generate', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const video = await prisma.video.findUnique({
    where: { id: req.params.id },
    include: { standards: true },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to generate this video');
  }

  if (video.status === 'PROCESSING') {
    throw new ValidationError('Video is already being generated');
  }

  // Update status to processing
  await prisma.video.update({
    where: { id: req.params.id },
    data: {
      status: 'PROCESSING',
      processingProgress: 0,
    },
  });

  // Start video generation asynchronously
  const generationService = new VideoGenerationService();
  generationService.generateVideo(video).catch(async (error) => {
    await prisma.video.update({
      where: { id: req.params.id },
      data: {
        status: 'FAILED',
        errorMessage: error.message,
      },
    });
  });

  // Log usage
  await prisma.usageRecord.create({
    data: {
      userId: req.user!.id,
      action: 'VIDEO_GENERATED',
      resourceType: 'video',
      resourceId: video.id,
    },
  });

  res.json({
    message: 'Video generation started',
    videoId: video.id,
    status: 'PROCESSING',
  });
}));

// Get video generation status
router.get('/:id/status', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const video = await prisma.video.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      status: true,
      processingProgress: true,
      errorMessage: true,
      videoUrl: true,
      thumbnailUrl: true,
    },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  res.json({ status: video });
}));

// Preview video content structure
router.post('/:id/preview', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const video = await prisma.video.findUnique({
    where: { id: req.params.id },
    include: { standards: true },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have access to this video');
  }

  // Generate preview structure
  const orchestrator = new ContentOrchestrator();
  const preview = await orchestrator.generatePreview({
    topic: video.topic,
    subject: video.subject,
    gradeLevel: video.gradeLevel,
    learningObjectives: video.learningObjectives,
    duration: video.duration,
    difficulty: video.difficulty,
    visualStyle: video.visualStyle,
    narrationStyle: video.narrationStyle,
  });

  res.json({ preview });
}));

// Delete video
router.delete('/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const video = await prisma.video.findUnique({
    where: { id: req.params.id },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to delete this video');
  }

  await prisma.video.delete({
    where: { id: req.params.id },
  });

  res.json({ message: 'Video deleted successfully' });
}));

// Publish video
router.post('/:id/publish', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const video = await prisma.video.findUnique({
    where: { id: req.params.id },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to publish this video');
  }

  if (!video.videoUrl) {
    throw new ValidationError('Video must be generated before publishing');
  }

  const updatedVideo = await prisma.video.update({
    where: { id: req.params.id },
    data: {
      status: 'PUBLISHED',
      publishedAt: new Date(),
    },
  });

  // Log usage
  await prisma.usageRecord.create({
    data: {
      userId: req.user!.id,
      action: 'VIDEO_PUBLISHED',
      resourceType: 'video',
      resourceId: video.id,
    },
  });

  res.json({
    message: 'Video published successfully',
    video: updatedVideo,
  });
}));

export default router;
