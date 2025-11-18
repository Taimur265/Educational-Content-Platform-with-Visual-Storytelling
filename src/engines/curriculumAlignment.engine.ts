import OpenAI from 'openai';
import { prisma } from '../server';
import { logger } from '../utils/logger';

interface AlignmentInput {
  subject: string;
  gradeLevel: string;
  topic: string;
  learningObjectives: string[];
  standardCodes?: string[];
}

interface AlignedStandard {
  id: string;
  code: string;
  title: string;
  description: string;
  relevanceScore: number;
}

interface CurriculumContext {
  prerequisiteKnowledge: string[];
  subsequentTopics: string[];
  crossCurricularConnections: string[];
  keyVocabulary: string[];
  commonMisconceptions: string[];
}

export class CurriculumAlignmentEngine {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async alignContent(input: AlignmentInput): Promise<AlignedStandard[]> {
    logger.info('Aligning content with curriculum standards', { input });

    // If specific standard codes are provided, fetch them directly
    if (input.standardCodes && input.standardCodes.length > 0) {
      const standards = await prisma.standard.findMany({
        where: {
          code: { in: input.standardCodes },
        },
      });

      return standards.map(s => ({
        id: s.id,
        code: s.code,
        title: s.title,
        description: s.description,
        relevanceScore: 1.0,
      }));
    }

    // Otherwise, intelligently find relevant standards
    const standards = await this.findRelevantStandards(input);
    return standards;
  }

  private async findRelevantStandards(input: AlignmentInput): Promise<AlignedStandard[]> {
    // Fetch potential standards from database
    const candidateStandards = await prisma.standard.findMany({
      where: {
        subject: input.subject,
        gradeLevel: input.gradeLevel,
      },
      take: 100,
    });

    if (candidateStandards.length === 0) {
      logger.warn('No standards found for subject and grade level', {
        subject: input.subject,
        gradeLevel: input.gradeLevel,
      });
      return [];
    }

    // Use AI to rank standards by relevance
    const prompt = `
You are an expert curriculum alignment specialist. Given the following educational content and learning objectives, rank the provided standards by relevance.

Topic: ${input.topic}
Subject: ${input.subject}
Grade Level: ${input.gradeLevel}

Learning Objectives:
${input.learningObjectives.map((obj, i) => `${i + 1}. ${obj}`).join('\n')}

Standards to evaluate:
${candidateStandards.map(s => `[${s.code}] ${s.title}: ${s.description}`).join('\n')}

Return a JSON array of the most relevant standard codes with their relevance scores (0.0 to 1.0).
Format: [{"code": "STANDARD.CODE", "score": 0.95}, ...]
Only include standards with relevance score >= 0.6.
Return at most 10 standards.
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are a curriculum alignment expert. Return only valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      });

      const result = JSON.parse(response.choices[0].message.content || '{"standards": []}');
      const rankedCodes = result.standards || result;

      // Map back to full standard objects
      const alignedStandards: AlignedStandard[] = [];

      for (const ranked of rankedCodes) {
        const standard = candidateStandards.find(s => s.code === ranked.code);
        if (standard) {
          alignedStandards.push({
            id: standard.id,
            code: standard.code,
            title: standard.title,
            description: standard.description,
            relevanceScore: ranked.score,
          });
        }
      }

      // Sort by relevance score
      alignedStandards.sort((a, b) => b.relevanceScore - a.relevanceScore);

      logger.info('Standards aligned successfully', {
        count: alignedStandards.length,
      });

      return alignedStandards;
    } catch (error) {
      logger.error('Error in AI standard alignment', { error });
      // Fallback: return first few standards
      return candidateStandards.slice(0, 5).map(s => ({
        id: s.id,
        code: s.code,
        title: s.title,
        description: s.description,
        relevanceScore: 0.5,
      }));
    }
  }

  async getCurriculumContext(input: AlignmentInput): Promise<CurriculumContext> {
    const prompt = `
You are a curriculum specialist. Provide curriculum context for the following educational topic.

Topic: ${input.topic}
Subject: ${input.subject}
Grade Level: ${input.gradeLevel}

Learning Objectives:
${input.learningObjectives.map((obj, i) => `${i + 1}. ${obj}`).join('\n')}

Provide the following in JSON format:
1. prerequisiteKnowledge: Array of concepts students should already know
2. subsequentTopics: Array of topics this prepares students for
3. crossCurricularConnections: Connections to other subjects
4. keyVocabulary: Important terms students should learn
5. commonMisconceptions: Common misunderstandings about this topic
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are a curriculum expert. Return only valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.5,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      return {
        prerequisiteKnowledge: result.prerequisiteKnowledge || [],
        subsequentTopics: result.subsequentTopics || [],
        crossCurricularConnections: result.crossCurricularConnections || [],
        keyVocabulary: result.keyVocabulary || [],
        commonMisconceptions: result.commonMisconceptions || [],
      };
    } catch (error) {
      logger.error('Error getting curriculum context', { error });
      return {
        prerequisiteKnowledge: [],
        subsequentTopics: [],
        crossCurricularConnections: [],
        keyVocabulary: [],
        commonMisconceptions: [],
      };
    }
  }

  async suggestLearningObjectives(
    subject: string,
    gradeLevel: string,
    topic: string
  ): Promise<string[]> {
    const prompt = `
Generate 4-6 specific, measurable learning objectives for the following topic.
Use Bloom's Taxonomy verbs and make them appropriate for the grade level.

Subject: ${subject}
Grade Level: ${gradeLevel}
Topic: ${topic}

Format as a JSON array of strings.
Each objective should start with "Students will be able to..."
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an educational objectives specialist. Return only valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
      });

      const result = JSON.parse(response.choices[0].message.content || '{"objectives": []}');
      return result.objectives || result;
    } catch (error) {
      logger.error('Error generating learning objectives', { error });
      return [
        `Students will be able to understand the key concepts of ${topic}`,
        `Students will be able to apply knowledge of ${topic} to solve problems`,
        `Students will be able to analyze examples related to ${topic}`,
      ];
    }
  }

  async identifyStandardsGaps(
    organizationId: string,
    subject: string,
    gradeLevel: string
  ): Promise<any> {
    // Find standards that have few or no videos aligned to them
    const standardsWithCoverage = await prisma.standard.findMany({
      where: {
        subject,
        gradeLevel,
      },
      include: {
        _count: {
          select: { videos: true },
        },
      },
    });

    const gaps = standardsWithCoverage
      .filter(s => s._count.videos === 0)
      .map(s => ({
        code: s.code,
        title: s.title,
        description: s.description,
      }));

    const partialCoverage = standardsWithCoverage
      .filter(s => s._count.videos > 0 && s._count.videos < 3)
      .map(s => ({
        code: s.code,
        title: s.title,
        videoCount: s._count.videos,
      }));

    return {
      uncovered: gaps,
      partialCoverage,
      totalStandards: standardsWithCoverage.length,
      coveredStandards: standardsWithCoverage.filter(s => s._count.videos > 0).length,
    };
  }

  async generatePacingGuide(
    standards: AlignedStandard[],
    availableTime: number // in class periods
  ): Promise<any[]> {
    const prompt = `
Create a pacing guide for teaching the following standards in ${availableTime} class periods.

Standards:
${standards.map(s => `[${s.code}] ${s.title}`).join('\n')}

Return a JSON array with suggested time allocation and sequencing.
Format: [{"standard": "CODE", "periods": 2, "sequence": 1, "notes": "Introduction..."}, ...]
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are a curriculum pacing expert. Return only valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.5,
      });

      const result = JSON.parse(response.choices[0].message.content || '{"guide": []}');
      return result.guide || result;
    } catch (error) {
      logger.error('Error generating pacing guide', { error });
      // Distribute time evenly
      const periodsPerStandard = Math.floor(availableTime / standards.length);
      return standards.map((s, i) => ({
        standard: s.code,
        periods: periodsPerStandard,
        sequence: i + 1,
        notes: '',
      }));
    }
  }
}
