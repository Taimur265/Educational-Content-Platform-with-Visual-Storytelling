import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../server';
import { asyncHandler, NotFoundError, ValidationError, ForbiddenError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { LMSIntegrationService } from '../services/lmsIntegration.service';

const router = Router();

// Get user's LMS connections
router.get('/connections', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const connections = await prisma.lMSConnection.findMany({
    where: { userId: req.user!.id },
    select: {
      id: true,
      platform: true,
      instanceUrl: true,
      isActive: true,
      lastSyncAt: true,
      createdAt: true,
    },
  });

  res.json({ connections });
}));

// Create LMS connection
router.post('/connect', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const schema = z.object({
    platform: z.enum(['CANVAS', 'BLACKBOARD', 'GOOGLE_CLASSROOM', 'MOODLE', 'SCHOOLOGY', 'BRIGHTSPACE']),
    instanceUrl: z.string().url().optional(),
    accessToken: z.string(),
    refreshToken: z.string().optional(),
  });

  const data = schema.parse(req.body);

  // Check if connection already exists
  const existing = await prisma.lMSConnection.findUnique({
    where: {
      userId_platform: {
        userId: req.user!.id,
        platform: data.platform,
      },
    },
  });

  if (existing) {
    // Update existing connection
    const updated = await prisma.lMSConnection.update({
      where: { id: existing.id },
      data: {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        instanceUrl: data.instanceUrl,
        isActive: true,
      },
    });

    return res.json({
      message: 'LMS connection updated',
      connection: {
        id: updated.id,
        platform: updated.platform,
        instanceUrl: updated.instanceUrl,
        isActive: updated.isActive,
      },
    });
  }

  // Create new connection
  const connection = await prisma.lMSConnection.create({
    data: {
      userId: req.user!.id,
      platform: data.platform,
      instanceUrl: data.instanceUrl,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    },
  });

  res.status(201).json({
    message: 'LMS connected successfully',
    connection: {
      id: connection.id,
      platform: connection.platform,
      instanceUrl: connection.instanceUrl,
      isActive: connection.isActive,
    },
  });
}));

// Disconnect LMS
router.delete('/connections/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const connection = await prisma.lMSConnection.findUnique({
    where: { id: req.params.id },
  });

  if (!connection) {
    throw new NotFoundError('LMS connection not found');
  }

  if (connection.userId !== req.user!.id) {
    throw new ForbiddenError('You do not have permission to disconnect this LMS');
  }

  await prisma.lMSConnection.delete({
    where: { id: req.params.id },
  });

  res.json({ message: 'LMS disconnected successfully' });
}));

// Get courses from connected LMS
router.get('/connections/:id/courses', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const connection = await prisma.lMSConnection.findUnique({
    where: { id: req.params.id },
  });

  if (!connection) {
    throw new NotFoundError('LMS connection not found');
  }

  if (connection.userId !== req.user!.id) {
    throw new ForbiddenError('You do not have access to this LMS connection');
  }

  const lmsService = new LMSIntegrationService();
  const courses = await lmsService.getCourses(connection);

  res.json({ courses });
}));

// Publish video to LMS
router.post('/publish', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const schema = z.object({
    videoId: z.string(),
    connectionId: z.string(),
    courseId: z.string(),
    moduleName: z.string().optional(),
  });

  const data = schema.parse(req.body);

  // Verify video ownership
  const video = await prisma.video.findUnique({
    where: { id: data.videoId },
  });

  if (!video) {
    throw new NotFoundError('Video not found');
  }

  if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    throw new ForbiddenError('You do not have permission to publish this video');
  }

  if (!video.videoUrl) {
    throw new ValidationError('Video must be generated before publishing to LMS');
  }

  // Verify connection
  const connection = await prisma.lMSConnection.findUnique({
    where: { id: data.connectionId },
  });

  if (!connection) {
    throw new NotFoundError('LMS connection not found');
  }

  if (connection.userId !== req.user!.id) {
    throw new ForbiddenError('You do not have access to this LMS connection');
  }

  // Publish to LMS
  const lmsService = new LMSIntegrationService();
  const result = await lmsService.publishVideo(connection, video, data.courseId, data.moduleName);

  // Create publication record
  const publication = await prisma.lMSPublication.create({
    data: {
      videoId: data.videoId,
      connectionId: data.connectionId,
      externalId: result.externalId,
      courseId: data.courseId,
      moduleName: data.moduleName,
      status: 'PUBLISHED',
      publishedAt: new Date(),
    },
  });

  // Log usage
  await prisma.usageRecord.create({
    data: {
      userId: req.user!.id,
      action: 'LMS_SYNCED',
      resourceType: 'video',
      resourceId: video.id,
      metadata: {
        platform: connection.platform,
        courseId: data.courseId,
      },
    },
  });

  res.json({
    message: 'Video published to LMS successfully',
    publication: {
      id: publication.id,
      externalId: publication.externalId,
      status: publication.status,
    },
  });
}));

// Get publication status
router.get('/publications/:videoId', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const publications = await prisma.lMSPublication.findMany({
    where: {
      videoId: req.params.videoId,
      connection: {
        userId: req.user!.id,
      },
    },
    include: {
      connection: {
        select: {
          platform: true,
          instanceUrl: true,
        },
      },
    },
  });

  res.json({ publications });
}));

// Remove video from LMS
router.delete('/publications/:id', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const publication = await prisma.lMSPublication.findUnique({
    where: { id: req.params.id },
    include: {
      connection: true,
      video: true,
    },
  });

  if (!publication) {
    throw new NotFoundError('Publication not found');
  }

  if (publication.connection.userId !== req.user!.id) {
    throw new ForbiddenError('You do not have permission to remove this publication');
  }

  // Remove from LMS
  const lmsService = new LMSIntegrationService();
  await lmsService.removeVideo(publication.connection, publication.externalId);

  // Update publication status
  await prisma.lMSPublication.update({
    where: { id: req.params.id },
    data: { status: 'REMOVED' },
  });

  res.json({ message: 'Video removed from LMS successfully' });
}));

// OAuth callback for LMS platforms
router.get('/oauth/callback/:platform', asyncHandler(async (req: Request, res: Response) => {
  const { platform } = req.params;
  const { code, state } = req.query;

  if (!code || !state) {
    throw new ValidationError('Missing OAuth parameters');
  }

  const lmsService = new LMSIntegrationService();
  const tokens = await lmsService.handleOAuthCallback(
    platform as any,
    code as string,
    state as string
  );

  // Redirect to frontend with success
  res.redirect(`${process.env.FRONTEND_URL}/settings/lms?connected=${platform}`);
}));

// Initiate OAuth flow
router.get('/oauth/initiate/:platform', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { platform } = req.params;

  const lmsService = new LMSIntegrationService();
  const authUrl = await lmsService.getOAuthUrl(platform as any, req.user!.id);

  res.json({ authUrl });
}));

export default router;
