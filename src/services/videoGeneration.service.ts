import axios from 'axios';
import { prisma } from '../server';
import { logger } from '../utils/logger';
import { ContentOrchestrator } from '../engines/contentOrchestrator.engine';
import { ScientificAccuracyValidator } from '../engines/scientificAccuracy.engine';
import { Video } from '@prisma/client';

interface GenerationProgress {
  stage: string;
  progress: number;
  message: string;
}

interface GeneratedVideo {
  videoUrl: string;
  thumbnailUrl: string;
  transcriptUrl: string;
  captionsUrl: string;
  duration: number;
}

export class VideoGenerationService {
  private orchestrator: ContentOrchestrator;
  private accuracyValidator: ScientificAccuracyValidator;

  constructor() {
    this.orchestrator = new ContentOrchestrator();
    this.accuracyValidator = new ScientificAccuracyValidator();
  }

  async generateVideo(video: Video): Promise<GeneratedVideo> {
    logger.info('Starting video generation', { videoId: video.id });

    try {
      // Stage 1: Orchestrate content (20%)
      await this.updateProgress(video.id, {
        stage: 'orchestrating',
        progress: 5,
        message: 'Orchestrating educational content...',
      });

      const scenes = await this.orchestrator.orchestrateContent({
        topic: video.topic,
        subject: video.subject,
        gradeLevel: video.gradeLevel,
        learningObjectives: video.learningObjectives,
        duration: video.duration,
        difficulty: video.difficulty,
        visualStyle: video.visualStyle,
        narrationStyle: video.narrationStyle,
      });

      await this.updateProgress(video.id, {
        stage: 'orchestrating',
        progress: 20,
        message: 'Content structure complete',
      });

      // Stage 2: Validate accuracy (30%)
      await this.updateProgress(video.id, {
        stage: 'validating',
        progress: 25,
        message: 'Validating scientific accuracy...',
      });

      const scriptsToValidate = scenes.map(s => s.narration.text);
      const validationResults = await this.accuracyValidator.validateScript(
        scriptsToValidate,
        video.subject,
        video.gradeLevel,
        video.topic
      );

      // Check for critical accuracy issues
      const criticalIssues = validationResults.filter(
        r => !r.isAccurate && r.confidence < 0.7
      );

      if (criticalIssues.length > 0) {
        logger.warn('Accuracy issues found, applying corrections', {
          videoId: video.id,
          issueCount: criticalIssues.length,
        });

        // Apply corrections
        for (let i = 0; i < criticalIssues.length; i++) {
          if (criticalIssues[i].corrections.length > 0) {
            const correction = criticalIssues[i].corrections[0];
            scenes[i].narration.text = scenes[i].narration.text.replace(
              correction.original,
              correction.corrected
            );
          }
        }
      }

      await this.updateProgress(video.id, {
        stage: 'validating',
        progress: 30,
        message: 'Content validated',
      });

      // Stage 3: Generate visuals (60%)
      await this.updateProgress(video.id, {
        stage: 'generating_visuals',
        progress: 35,
        message: 'Generating visual content...',
      });

      const combinedContent = await this.orchestrator.combineMultiModalContent(scenes);

      // Generate video using external API
      const generatedAssets = await this.generateVideoAssets(combinedContent, video.id);

      await this.updateProgress(video.id, {
        stage: 'generating_visuals',
        progress: 60,
        message: 'Visual content generated',
      });

      // Stage 4: Generate audio (80%)
      await this.updateProgress(video.id, {
        stage: 'generating_audio',
        progress: 65,
        message: 'Generating narration audio...',
      });

      const audioAssets = await this.generateAudioAssets(scenes, video.id);

      await this.updateProgress(video.id, {
        stage: 'generating_audio',
        progress: 80,
        message: 'Audio generated',
      });

      // Stage 5: Combine and finalize (100%)
      await this.updateProgress(video.id, {
        stage: 'finalizing',
        progress: 85,
        message: 'Combining and finalizing video...',
      });

      const finalVideo = await this.combineAssets(
        generatedAssets,
        audioAssets,
        video.id
      );

      // Generate accessibility assets
      const accessibilityAssets = await this.generateAccessibilityAssets(
        scenes,
        video.id
      );

      // Update video record with generated assets
      await prisma.video.update({
        where: { id: video.id },
        data: {
          videoUrl: finalVideo.videoUrl,
          thumbnailUrl: finalVideo.thumbnailUrl,
          transcriptUrl: accessibilityAssets.transcriptUrl,
          captionsUrl: accessibilityAssets.captionsUrl,
          scenes: scenes,
          pausePoints: scenes.flatMap(s => s.narration.pausePoints),
          status: 'REVIEW',
          processingProgress: 100,
        },
      });

      await this.updateProgress(video.id, {
        stage: 'complete',
        progress: 100,
        message: 'Video generation complete',
      });

      logger.info('Video generation complete', { videoId: video.id });

      return {
        videoUrl: finalVideo.videoUrl,
        thumbnailUrl: finalVideo.thumbnailUrl,
        transcriptUrl: accessibilityAssets.transcriptUrl,
        captionsUrl: accessibilityAssets.captionsUrl,
        duration: video.duration,
      };
    } catch (error) {
      logger.error('Video generation failed', { videoId: video.id, error });

      await prisma.video.update({
        where: { id: video.id },
        data: {
          status: 'FAILED',
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
        },
      });

      throw error;
    }
  }

  private async updateProgress(videoId: string, progress: GenerationProgress): Promise<void> {
    await prisma.video.update({
      where: { id: videoId },
      data: {
        processingProgress: progress.progress,
      },
    });

    logger.info('Generation progress', { videoId, ...progress });
  }

  private async generateVideoAssets(content: any, videoId: string): Promise<any> {
    // In production, this would call a video generation API like Synthesia, D-ID, or custom VEO
    const apiEndpoint = process.env.VIDEO_API_ENDPOINT;
    const apiKey = process.env.VIDEO_API_KEY;

    if (!apiEndpoint || !apiKey) {
      // Mock response for development
      return {
        scenes: content.scenes.map((scene: any, i: number) => ({
          id: scene.id,
          videoUrl: `https://storage.example.com/videos/${videoId}/scene-${i + 1}.mp4`,
        })),
      };
    }

    try {
      const response = await axios.post(
        apiEndpoint,
        {
          scenes: content.scenes.map((scene: any) => ({
            prompt: scene.visual.prompt,
            duration: scene.duration,
            style: scene.visual.style,
          })),
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 300000, // 5 minutes
        }
      );

      return response.data;
    } catch (error) {
      logger.error('Error generating video assets', { error });
      throw new Error('Failed to generate video visuals');
    }
  }

  private async generateAudioAssets(scenes: any[], videoId: string): Promise<any> {
    // Generate TTS audio for narration
    // In production, this would use a TTS service like Amazon Polly, Google TTS, or ElevenLabs

    const audioUrls: string[] = [];

    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      // Mock URL for development
      audioUrls.push(`https://storage.example.com/audio/${videoId}/scene-${i + 1}.mp3`);
    }

    return {
      sceneAudio: audioUrls,
      totalDuration: scenes.reduce((sum, s) => sum + s.duration, 0),
    };
  }

  private async combineAssets(
    videoAssets: any,
    audioAssets: any,
    videoId: string
  ): Promise<any> {
    // Combine video and audio assets
    // In production, this would use FFmpeg or a video processing service

    return {
      videoUrl: `https://storage.example.com/videos/${videoId}/final.mp4`,
      thumbnailUrl: `https://storage.example.com/videos/${videoId}/thumbnail.jpg`,
    };
  }

  private async generateAccessibilityAssets(
    scenes: any[],
    videoId: string
  ): Promise<any> {
    // Generate transcript
    const transcript = scenes
      .map((scene, i) => `[${this.formatTime(scene.startTime)}] ${scene.narration.text}`)
      .join('\n\n');

    // Generate VTT captions
    const captions = this.generateVTTCaptions(scenes);

    // In production, upload these to storage
    return {
      transcriptUrl: `https://storage.example.com/videos/${videoId}/transcript.txt`,
      captionsUrl: `https://storage.example.com/videos/${videoId}/captions.vtt`,
      transcript,
      captions,
    };
  }

  private generateVTTCaptions(scenes: any[]): string {
    let vtt = 'WEBVTT\n\n';

    for (const scene of scenes) {
      const words = scene.narration.text.split(' ');
      const wordsPerCaption = 8;
      const captionDuration = scene.duration / Math.ceil(words.length / wordsPerCaption);

      let currentTime = scene.startTime;

      for (let i = 0; i < words.length; i += wordsPerCaption) {
        const captionWords = words.slice(i, i + wordsPerCaption).join(' ');
        const startTime = this.formatVTTTime(currentTime);
        const endTime = this.formatVTTTime(currentTime + captionDuration);

        vtt += `${startTime} --> ${endTime}\n${captionWords}\n\n`;

        currentTime += captionDuration;
      }
    }

    return vtt;
  }

  private formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  private formatVTTTime(seconds: number): string {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);

    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
  }

  async getGenerationStatus(videoId: string): Promise<any> {
    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: {
        status: true,
        processingProgress: true,
        errorMessage: true,
        videoUrl: true,
      },
    });

    return video;
  }
}
