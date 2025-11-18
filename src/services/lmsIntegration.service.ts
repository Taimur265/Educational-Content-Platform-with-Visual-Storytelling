import axios from 'axios';
import { logger } from '../utils/logger';
import { LMSConnection, LMSPlatform, Video } from '@prisma/client';

interface Course {
  id: string;
  name: string;
  code?: string;
}

interface PublishResult {
  externalId: string;
  url: string;
}

export class LMSIntegrationService {
  private platformConfigs: Record<LMSPlatform, any> = {
    CANVAS: {
      name: 'Canvas',
      authUrl: 'https://canvas.instructure.com/login/oauth2/auth',
      tokenUrl: 'https://canvas.instructure.com/login/oauth2/token',
      scopes: ['url:GET|/api/v1/courses', 'url:POST|/api/v1/courses/:course_id/external_tools'],
    },
    GOOGLE_CLASSROOM: {
      name: 'Google Classroom',
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scopes: [
        'https://www.googleapis.com/auth/classroom.courses.readonly',
        'https://www.googleapis.com/auth/classroom.coursework.students',
      ],
    },
    MOODLE: {
      name: 'Moodle',
      useToken: true, // Uses API tokens instead of OAuth
    },
    BLACKBOARD: {
      name: 'Blackboard',
      authUrl: '/learn/api/public/v1/oauth2/authorizationcode',
      tokenUrl: '/learn/api/public/v1/oauth2/token',
    },
    SCHOOLOGY: {
      name: 'Schoology',
      authUrl: 'https://api.schoology.com/v1/oauth/authorize',
      tokenUrl: 'https://api.schoology.com/v1/oauth/access_token',
    },
    BRIGHTSPACE: {
      name: 'Brightspace (D2L)',
      authUrl: '/d2l/auth/api/token',
    },
  };

  async getCourses(connection: LMSConnection): Promise<Course[]> {
    logger.info('Fetching courses from LMS', { platform: connection.platform });

    switch (connection.platform) {
      case 'CANVAS':
        return this.getCanvasCourses(connection);
      case 'GOOGLE_CLASSROOM':
        return this.getGoogleClassroomCourses(connection);
      case 'MOODLE':
        return this.getMoodleCourses(connection);
      case 'BLACKBOARD':
        return this.getBlackboardCourses(connection);
      default:
        throw new Error(`Unsupported LMS platform: ${connection.platform}`);
    }
  }

  async publishVideo(
    connection: LMSConnection,
    video: Video,
    courseId: string,
    moduleName?: string
  ): Promise<PublishResult> {
    logger.info('Publishing video to LMS', {
      platform: connection.platform,
      videoId: video.id,
      courseId,
    });

    switch (connection.platform) {
      case 'CANVAS':
        return this.publishToCanvas(connection, video, courseId, moduleName);
      case 'GOOGLE_CLASSROOM':
        return this.publishToGoogleClassroom(connection, video, courseId);
      case 'MOODLE':
        return this.publishToMoodle(connection, video, courseId, moduleName);
      case 'BLACKBOARD':
        return this.publishToBlackboard(connection, video, courseId);
      default:
        throw new Error(`Unsupported LMS platform: ${connection.platform}`);
    }
  }

  async removeVideo(connection: LMSConnection, externalId: string): Promise<void> {
    logger.info('Removing video from LMS', {
      platform: connection.platform,
      externalId,
    });

    // Implementation depends on platform
    // Most platforms require DELETE to specific resource endpoint
  }

  async getOAuthUrl(platform: LMSPlatform, userId: string): Promise<string> {
    const config = this.platformConfigs[platform];

    if (!config.authUrl) {
      throw new Error(`OAuth not supported for ${platform}`);
    }

    const state = Buffer.from(JSON.stringify({ userId, platform })).toString('base64');
    const redirectUri = `${process.env.API_URL}/api/v1/lms/oauth/callback/${platform.toLowerCase()}`;

    const params = new URLSearchParams({
      client_id: this.getClientId(platform),
      response_type: 'code',
      redirect_uri: redirectUri,
      state,
      scope: config.scopes?.join(' ') || '',
    });

    // Handle platform-specific auth URLs
    if (platform === 'CANVAS') {
      return `${config.authUrl}?${params.toString()}`;
    }

    if (platform === 'GOOGLE_CLASSROOM') {
      params.append('access_type', 'offline');
      params.append('prompt', 'consent');
      return `${config.authUrl}?${params.toString()}`;
    }

    return `${config.authUrl}?${params.toString()}`;
  }

  async handleOAuthCallback(
    platform: LMSPlatform,
    code: string,
    state: string
  ): Promise<{ accessToken: string; refreshToken?: string }> {
    const { userId } = JSON.parse(Buffer.from(state, 'base64').toString());
    const config = this.platformConfigs[platform];

    const redirectUri = `${process.env.API_URL}/api/v1/lms/oauth/callback/${platform.toLowerCase()}`;

    const response = await axios.post(config.tokenUrl, {
      grant_type: 'authorization_code',
      client_id: this.getClientId(platform),
      client_secret: this.getClientSecret(platform),
      code,
      redirect_uri: redirectUri,
    });

    return {
      accessToken: response.data.access_token,
      refreshToken: response.data.refresh_token,
    };
  }

  private getClientId(platform: LMSPlatform): string {
    const envMap: Record<LMSPlatform, string> = {
      CANVAS: 'CANVAS_CLIENT_ID',
      GOOGLE_CLASSROOM: 'GOOGLE_CLASSROOM_CLIENT_ID',
      MOODLE: 'MOODLE_CLIENT_ID',
      BLACKBOARD: 'BLACKBOARD_CLIENT_ID',
      SCHOOLOGY: 'SCHOOLOGY_CLIENT_ID',
      BRIGHTSPACE: 'BRIGHTSPACE_CLIENT_ID',
    };

    return process.env[envMap[platform]] || '';
  }

  private getClientSecret(platform: LMSPlatform): string {
    const envMap: Record<LMSPlatform, string> = {
      CANVAS: 'CANVAS_CLIENT_SECRET',
      GOOGLE_CLASSROOM: 'GOOGLE_CLASSROOM_CLIENT_SECRET',
      MOODLE: 'MOODLE_CLIENT_SECRET',
      BLACKBOARD: 'BLACKBOARD_CLIENT_SECRET',
      SCHOOLOGY: 'SCHOOLOGY_CLIENT_SECRET',
      BRIGHTSPACE: 'BRIGHTSPACE_CLIENT_SECRET',
    };

    return process.env[envMap[platform]] || '';
  }

  // Platform-specific implementations

  private async getCanvasCourses(connection: LMSConnection): Promise<Course[]> {
    const baseUrl = connection.instanceUrl || 'https://canvas.instructure.com';

    try {
      const response = await axios.get(`${baseUrl}/api/v1/courses`, {
        headers: {
          Authorization: `Bearer ${connection.accessToken}`,
        },
        params: {
          enrollment_type: 'teacher',
          state: ['available', 'unpublished'],
        },
      });

      return response.data.map((course: any) => ({
        id: course.id.toString(),
        name: course.name,
        code: course.course_code,
      }));
    } catch (error) {
      logger.error('Error fetching Canvas courses', { error });
      throw new Error('Failed to fetch courses from Canvas');
    }
  }

  private async publishToCanvas(
    connection: LMSConnection,
    video: Video,
    courseId: string,
    moduleName?: string
  ): Promise<PublishResult> {
    const baseUrl = connection.instanceUrl || 'https://canvas.instructure.com';

    try {
      // Create external tool link
      const response = await axios.post(
        `${baseUrl}/api/v1/courses/${courseId}/external_tools`,
        {
          name: video.title,
          consumer_key: 'edu-platform',
          shared_secret: 'shared-secret',
          url: video.videoUrl,
          description: video.description,
        },
        {
          headers: {
            Authorization: `Bearer ${connection.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return {
        externalId: response.data.id.toString(),
        url: `${baseUrl}/courses/${courseId}/external_tools/${response.data.id}`,
      };
    } catch (error) {
      logger.error('Error publishing to Canvas', { error });
      throw new Error('Failed to publish video to Canvas');
    }
  }

  private async getGoogleClassroomCourses(connection: LMSConnection): Promise<Course[]> {
    try {
      const response = await axios.get(
        'https://classroom.googleapis.com/v1/courses',
        {
          headers: {
            Authorization: `Bearer ${connection.accessToken}`,
          },
          params: {
            teacherId: 'me',
            courseStates: 'ACTIVE',
          },
        }
      );

      return (response.data.courses || []).map((course: any) => ({
        id: course.id,
        name: course.name,
        code: course.section,
      }));
    } catch (error) {
      logger.error('Error fetching Google Classroom courses', { error });
      throw new Error('Failed to fetch courses from Google Classroom');
    }
  }

  private async publishToGoogleClassroom(
    connection: LMSConnection,
    video: Video,
    courseId: string
  ): Promise<PublishResult> {
    try {
      const response = await axios.post(
        `https://classroom.googleapis.com/v1/courses/${courseId}/courseWorkMaterials`,
        {
          title: video.title,
          description: video.description,
          materials: [
            {
              link: {
                url: video.videoUrl,
                title: video.title,
              },
            },
          ],
          state: 'PUBLISHED',
        },
        {
          headers: {
            Authorization: `Bearer ${connection.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return {
        externalId: response.data.id,
        url: response.data.alternateLink,
      };
    } catch (error) {
      logger.error('Error publishing to Google Classroom', { error });
      throw new Error('Failed to publish video to Google Classroom');
    }
  }

  private async getMoodleCourses(connection: LMSConnection): Promise<Course[]> {
    const baseUrl = connection.instanceUrl;

    if (!baseUrl) {
      throw new Error('Moodle instance URL required');
    }

    try {
      const response = await axios.get(`${baseUrl}/webservice/rest/server.php`, {
        params: {
          wstoken: connection.accessToken,
          wsfunction: 'core_course_get_courses',
          moodlewsrestformat: 'json',
        },
      });

      return response.data.map((course: any) => ({
        id: course.id.toString(),
        name: course.fullname,
        code: course.shortname,
      }));
    } catch (error) {
      logger.error('Error fetching Moodle courses', { error });
      throw new Error('Failed to fetch courses from Moodle');
    }
  }

  private async publishToMoodle(
    connection: LMSConnection,
    video: Video,
    courseId: string,
    moduleName?: string
  ): Promise<PublishResult> {
    const baseUrl = connection.instanceUrl;

    if (!baseUrl) {
      throw new Error('Moodle instance URL required');
    }

    try {
      // Add URL resource to course
      const response = await axios.post(`${baseUrl}/webservice/rest/server.php`, null, {
        params: {
          wstoken: connection.accessToken,
          wsfunction: 'mod_url_add_url',
          moodlewsrestformat: 'json',
          courseid: courseId,
          name: video.title,
          url: video.videoUrl,
          intro: video.description,
        },
      });

      return {
        externalId: response.data.cmid?.toString() || 'unknown',
        url: `${baseUrl}/mod/url/view.php?id=${response.data.cmid}`,
      };
    } catch (error) {
      logger.error('Error publishing to Moodle', { error });
      throw new Error('Failed to publish video to Moodle');
    }
  }

  private async getBlackboardCourses(connection: LMSConnection): Promise<Course[]> {
    const baseUrl = connection.instanceUrl;

    if (!baseUrl) {
      throw new Error('Blackboard instance URL required');
    }

    try {
      const response = await axios.get(`${baseUrl}/learn/api/public/v1/courses`, {
        headers: {
          Authorization: `Bearer ${connection.accessToken}`,
        },
      });

      return response.data.results.map((course: any) => ({
        id: course.id,
        name: course.name,
        code: course.courseId,
      }));
    } catch (error) {
      logger.error('Error fetching Blackboard courses', { error });
      throw new Error('Failed to fetch courses from Blackboard');
    }
  }

  private async publishToBlackboard(
    connection: LMSConnection,
    video: Video,
    courseId: string
  ): Promise<PublishResult> {
    const baseUrl = connection.instanceUrl;

    if (!baseUrl) {
      throw new Error('Blackboard instance URL required');
    }

    try {
      const response = await axios.post(
        `${baseUrl}/learn/api/public/v1/courses/${courseId}/contents`,
        {
          title: video.title,
          contentHandler: {
            id: 'resource/x-bb-externallink',
            url: video.videoUrl,
          },
          description: video.description,
          availability: {
            available: 'Yes',
          },
        },
        {
          headers: {
            Authorization: `Bearer ${connection.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return {
        externalId: response.data.id,
        url: `${baseUrl}/webapps/blackboard/content/contentWrapper.jsp?content_id=${response.data.id}`,
      };
    } catch (error) {
      logger.error('Error publishing to Blackboard', { error });
      throw new Error('Failed to publish video to Blackboard');
    }
  }
}
