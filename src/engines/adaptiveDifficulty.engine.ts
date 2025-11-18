import OpenAI from 'openai';
import { logger } from '../utils/logger';
import { DifficultyLevel } from '@prisma/client';

interface DifficultyProfile {
  vocabularyLevel: number; // 1-10
  conceptualDepth: number; // 1-10
  exampleComplexity: number; // 1-10
  paceWordsPerMinute: number;
  sentenceComplexity: string;
  abstractionLevel: string;
  prerequisiteAssumptions: string[];
}

interface AdaptationResult {
  adaptedContent: string;
  vocabularyChanges: VocabularyChange[];
  simplifications: string[];
  additions: string[];
}

interface VocabularyChange {
  original: string;
  adapted: string;
  reason: string;
}

// Grade level profiles based on educational research
const GRADE_PROFILES: Record<string, DifficultyProfile> = {
  'K-2': {
    vocabularyLevel: 2,
    conceptualDepth: 2,
    exampleComplexity: 1,
    paceWordsPerMinute: 100,
    sentenceComplexity: 'simple',
    abstractionLevel: 'concrete',
    prerequisiteAssumptions: ['basic counting', 'letter recognition'],
  },
  '3-5': {
    vocabularyLevel: 4,
    conceptualDepth: 4,
    exampleComplexity: 3,
    paceWordsPerMinute: 120,
    sentenceComplexity: 'simple-compound',
    abstractionLevel: 'concrete-representational',
    prerequisiteAssumptions: ['basic math operations', 'reading fluency'],
  },
  '6-8': {
    vocabularyLevel: 6,
    conceptualDepth: 6,
    exampleComplexity: 5,
    paceWordsPerMinute: 140,
    sentenceComplexity: 'compound-complex',
    abstractionLevel: 'representational-abstract',
    prerequisiteAssumptions: ['pre-algebra', 'basic scientific method'],
  },
  '9-12': {
    vocabularyLevel: 8,
    conceptualDepth: 8,
    exampleComplexity: 7,
    paceWordsPerMinute: 150,
    sentenceComplexity: 'complex',
    abstractionLevel: 'abstract',
    prerequisiteAssumptions: ['algebra', 'scientific reasoning'],
  },
  'College': {
    vocabularyLevel: 9,
    conceptualDepth: 9,
    exampleComplexity: 8,
    paceWordsPerMinute: 160,
    sentenceComplexity: 'complex-technical',
    abstractionLevel: 'abstract-theoretical',
    prerequisiteAssumptions: ['calculus foundations', 'research literacy'],
  },
  'Professional': {
    vocabularyLevel: 10,
    conceptualDepth: 10,
    exampleComplexity: 9,
    paceWordsPerMinute: 170,
    sentenceComplexity: 'technical',
    abstractionLevel: 'theoretical',
    prerequisiteAssumptions: ['domain expertise', 'professional experience'],
  },
};

export class AdaptiveDifficultyEngine {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  getProfile(gradeLevel: string): DifficultyProfile {
    // Normalize grade level input
    const normalized = this.normalizeGradeLevel(gradeLevel);
    return GRADE_PROFILES[normalized] || GRADE_PROFILES['6-8'];
  }

  private normalizeGradeLevel(gradeLevel: string): string {
    const level = gradeLevel.toLowerCase();

    if (level.includes('k') || level.includes('1') || level.includes('2')) {
      return 'K-2';
    }
    if (['3', '4', '5'].some(g => level.includes(g)) && !level.includes('1')) {
      return '3-5';
    }
    if (['6', '7', '8'].some(g => level.includes(g))) {
      return '6-8';
    }
    if (['9', '10', '11', '12'].some(g => level.includes(g)) || level.includes('high')) {
      return '9-12';
    }
    if (level.includes('college') || level.includes('university') || level.includes('undergrad')) {
      return 'College';
    }
    if (level.includes('professional') || level.includes('graduate') || level.includes('advanced')) {
      return 'Professional';
    }

    return '6-8'; // default
  }

  async adaptContent(
    content: string,
    targetGradeLevel: string,
    subject: string
  ): Promise<AdaptationResult> {
    const profile = this.getProfile(targetGradeLevel);

    const prompt = `
Adapt this educational content for the specified grade level.

Original Content:
"${content}"

Target Grade Level: ${targetGradeLevel}
Subject: ${subject}

Adaptation Requirements:
- Vocabulary Level: ${profile.vocabularyLevel}/10
- Sentence Complexity: ${profile.sentenceComplexity}
- Abstraction Level: ${profile.abstractionLevel}
- Pace: ${profile.paceWordsPerMinute} words per minute

Guidelines:
1. Replace complex vocabulary with grade-appropriate alternatives
2. Adjust sentence length and complexity
3. Add concrete examples for abstract concepts at lower levels
4. Remove or simplify details that exceed prerequisite knowledge
5. Maintain scientific accuracy while simplifying

Return JSON:
{
  "adaptedContent": "the adapted content",
  "vocabularyChanges": [
    {"original": "term", "adapted": "simpler term", "reason": "why changed"}
  ],
  "simplifications": ["what was simplified"],
  "additions": ["examples or explanations added"]
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert in adapting educational content for different grade levels while maintaining accuracy.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.5,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      return {
        adaptedContent: result.adaptedContent || content,
        vocabularyChanges: result.vocabularyChanges || [],
        simplifications: result.simplifications || [],
        additions: result.additions || [],
      };
    } catch (error) {
      logger.error('Error adapting content', { error });
      return {
        adaptedContent: content,
        vocabularyChanges: [],
        simplifications: [],
        additions: [],
      };
    }
  }

  async generateGradeLevelExamples(
    concept: string,
    gradeLevel: string,
    count: number = 3
  ): Promise<string[]> {
    const profile = this.getProfile(gradeLevel);

    const prompt = `
Generate ${count} examples of "${concept}" appropriate for ${gradeLevel} students.

Requirements:
- Abstraction Level: ${profile.abstractionLevel}
- Use vocabulary at level ${profile.vocabularyLevel}/10
- Examples should be relatable to students at this level
- Each example should illustrate a different aspect of the concept

Return JSON: {"examples": ["example 1", "example 2", ...]}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert in creating age-appropriate educational examples.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.8,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.examples || [];
    } catch (error) {
      logger.error('Error generating examples', { error });
      return [];
    }
  }

  calculateReadingLevel(text: string): number {
    // Flesch-Kincaid Grade Level approximation
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const words = text.split(/\s+/).filter(w => w.length > 0);
    const syllables = this.countSyllables(text);

    if (sentences.length === 0 || words.length === 0) return 0;

    const avgSentenceLength = words.length / sentences.length;
    const avgSyllablesPerWord = syllables / words.length;

    // Flesch-Kincaid Grade Level formula
    const gradeLevel = 0.39 * avgSentenceLength + 11.8 * avgSyllablesPerWord - 15.59;

    return Math.max(0, Math.round(gradeLevel * 10) / 10);
  }

  private countSyllables(text: string): number {
    const words = text.toLowerCase().split(/\s+/);
    let count = 0;

    for (const word of words) {
      // Simple syllable counting heuristic
      const matches = word.match(/[aeiouy]+/g);
      if (matches) {
        count += matches.length;
        // Adjust for silent e
        if (word.endsWith('e') && word.length > 2) {
          count--;
        }
        // Ensure at least one syllable per word
        if (count < 1) count = 1;
      }
    }

    return count;
  }

  async suggestPrerequisites(
    topic: string,
    gradeLevel: string,
    subject: string
  ): Promise<string[]> {
    const prompt = `
What prerequisite knowledge should ${gradeLevel} students have before learning about "${topic}" in ${subject}?

List specific concepts and skills they should already understand.
Return JSON: {"prerequisites": ["prerequisite 1", "prerequisite 2", ...]}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are a curriculum sequencing expert.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.5,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.prerequisites || [];
    } catch (error) {
      logger.error('Error suggesting prerequisites', { error });
      return [];
    }
  }

  getPacingRecommendation(gradeLevel: string, contentType: string): any {
    const profile = this.getProfile(gradeLevel);

    const basePace = profile.paceWordsPerMinute;

    // Adjust for content type
    const adjustments: Record<string, number> = {
      'introduction': 0.9,
      'concept_explanation': 0.85,
      'worked_example': 0.8,
      'summary': 1.0,
      'practice': 0.75, // slower for student thinking time
    };

    const adjustment = adjustments[contentType.toLowerCase()] || 1.0;

    return {
      wordsPerMinute: Math.round(basePace * adjustment),
      pauseFrequency: profile.vocabularyLevel <= 4 ? 'frequent' : 'moderate',
      pauseDuration: profile.vocabularyLevel <= 4 ? 2 : 1.5, // seconds
      emphasisLevel: profile.vocabularyLevel <= 6 ? 'high' : 'moderate',
    };
  }
}
