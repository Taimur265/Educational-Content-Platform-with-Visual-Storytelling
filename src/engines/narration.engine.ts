import OpenAI from 'openai';
import { logger } from '../utils/logger';
import { AdaptiveDifficultyEngine } from './adaptiveDifficulty.engine';

interface NarrationInput {
  content: any;
  style: string;
  duration: number;
  gradeLevel: string;
}

interface NarrationOutput {
  text: string;
  pace: string;
  tone: string;
  pausePoints: number[];
  emphasis: string[];
  ssml?: string;
}

interface NarrationStyle {
  tone: string;
  pace: string;
  characteristics: string[];
  avoidances: string[];
}

// Pre-defined narration styles
const NARRATION_STYLES: Record<string, NarrationStyle> = {
  professional: {
    tone: 'Clear, authoritative, and encouraging',
    pace: 'Measured and deliberate',
    characteristics: [
      'Clear enunciation',
      'Strategic pauses for comprehension',
      'Emphasis on key terms',
      'Supportive encouragement',
    ],
    avoidances: [
      'Overly casual language',
      'Rushed delivery',
      'Monotone delivery',
    ],
  },
  conversational: {
    tone: 'Friendly and approachable',
    pace: 'Natural and relaxed',
    characteristics: [
      'Personal connection with viewer',
      'Rhetorical questions',
      'Relatable language',
      'Enthusiasm without being overwhelming',
    ],
    avoidances: [
      'Stiff formal language',
      'Excessive jargon',
      'Condescending tone',
    ],
  },
  storytelling: {
    tone: 'Engaging and narrative-driven',
    pace: 'Varied for dramatic effect',
    characteristics: [
      'Narrative arc',
      'Vivid descriptions',
      'Building suspense/curiosity',
      'Satisfying resolution',
    ],
    avoidances: [
      'Dry facts without context',
      'Breaking narrative flow',
      'Overexplaining',
    ],
  },
  inquiry: {
    tone: 'Curious and wondering',
    pace: 'Thoughtful with pauses for reflection',
    characteristics: [
      'Open-ended questions',
      'Prompting student thinking',
      'Building on observations',
      'Celebrating discovery',
    ],
    avoidances: [
      'Giving answers immediately',
      'Closed questions',
      'Lecturing tone',
    ],
  },
  enthusiastic: {
    tone: 'Excited and energetic',
    pace: 'Dynamic with energy variations',
    characteristics: [
      'Genuine excitement about content',
      'Highlighting amazing facts',
      'Building wonder',
      'Infectious enthusiasm',
    ],
    avoidances: [
      'Forced excitement',
      'Being over the top',
      'Not giving breathing room',
    ],
  },
};

export class NarrationEngine {
  private openai: OpenAI;
  private difficultyEngine: AdaptiveDifficultyEngine;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
    this.difficultyEngine = new AdaptiveDifficultyEngine();
  }

  async generateNarration(input: NarrationInput): Promise<NarrationOutput> {
    logger.info('Generating narration', {
      style: input.style,
      duration: input.duration,
    });

    const style = NARRATION_STYLES[input.style] || NARRATION_STYLES.professional;
    const pacing = this.difficultyEngine.getPacingRecommendation(
      input.gradeLevel,
      input.content.title
    );

    // Calculate target word count based on duration and pace
    const targetWords = Math.round((input.duration / 60) * pacing.wordsPerMinute);

    const prompt = `
Write narration for an educational video scene.

Scene: ${input.content.title}
Main Concept: ${input.content.mainConcept}
Key Points: ${input.content.keyPoints.join(', ')}
Grade Level: ${input.gradeLevel}
Duration: ${input.duration} seconds
Target Word Count: ${targetWords} words

Narration Style: ${input.style}
- Tone: ${style.tone}
- Pace: ${style.pace}
- Characteristics: ${style.characteristics.join(', ')}
- Avoid: ${style.avoidances.join(', ')}

Requirements:
1. Write exactly ${targetWords} words (±10%)
2. Include strategic pauses marked with [PAUSE]
3. Mark words to emphasize with *emphasis*
4. Match pacing to visual elements
5. Use appropriate vocabulary for grade level

Return JSON:
{
  "narrationText": "the full narration script",
  "keyEmphasis": ["words to emphasize"],
  "suggestedPauseTimestamps": [seconds from start for pauses]
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: `You are an expert educational narrator. Your narration should be ${style.tone.toLowerCase()}.`,
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      // Clean and process the narration text
      const processedText = this.processNarrationText(result.narrationText || '');

      return {
        text: processedText,
        pace: pacing.wordsPerMinute.toString() + ' wpm',
        tone: style.tone,
        pausePoints: result.suggestedPauseTimestamps || [],
        emphasis: result.keyEmphasis || [],
      };
    } catch (error) {
      logger.error('Error generating narration', { error });
      return {
        text: `In this section, we'll explore ${input.content.mainConcept}.`,
        pace: 'moderate',
        tone: 'professional',
        pausePoints: [],
        emphasis: [],
      };
    }
  }

  private processNarrationText(text: string): string {
    // Remove [PAUSE] markers for the text version
    // They'll be converted to timing data
    let processed = text.replace(/\[PAUSE\]/gi, '');

    // Clean up extra whitespace
    processed = processed.replace(/\s+/g, ' ').trim();

    // Remove emphasis markers for clean text
    // (Emphasis data is captured separately)
    processed = processed.replace(/\*(.*?)\*/g, '$1');

    return processed;
  }

  async generateSSML(narration: NarrationOutput): Promise<string> {
    // Generate SSML for text-to-speech engines
    let ssml = '<speak>\n';

    // Add prosody for overall pacing
    const rate = this.getPaceRate(narration.pace);
    ssml += `<prosody rate="${rate}">\n`;

    // Process text with emphasis and pauses
    let text = narration.text;

    // Add emphasis tags
    for (const word of narration.emphasis) {
      const regex = new RegExp(`\\b(${word})\\b`, 'gi');
      text = text.replace(regex, '<emphasis level="strong">$1</emphasis>');
    }

    // Split into sentences for pause insertion
    const sentences = text.split(/(?<=[.!?])\s+/);
    const sentenceCount = sentences.length;
    const pauseInterval = Math.floor(sentenceCount / (narration.pausePoints.length + 1));

    let sentenceIndex = 0;
    for (const sentence of sentences) {
      ssml += sentence + ' ';

      // Add pauses at appropriate intervals
      if (pauseInterval > 0 && ++sentenceIndex % pauseInterval === 0) {
        ssml += '<break time="500ms"/>\n';
      }
    }

    ssml += '</prosody>\n</speak>';

    return ssml;
  }

  private getPaceRate(pace: string): string {
    if (pace.includes('100') || pace.includes('slow')) return 'slow';
    if (pace.includes('160') || pace.includes('fast')) return 'fast';
    return 'medium';
  }

  async adjustNarrationTiming(
    narration: NarrationOutput,
    visualTimings: any[]
  ): Promise<NarrationOutput> {
    // Align narration with visual elements
    const prompt = `
Adjust this narration to better align with visual element timings.

Narration:
"${narration.text}"

Visual Elements Timing:
${visualTimings.map(v => `- ${v.element}: ${v.startTime}s - ${v.endTime}s`).join('\n')}

Identify where pauses should occur to sync with visual changes.
Return JSON: {"adjustedPausePoints": [seconds], "segmentBreaks": [{"text": "segment", "duration": seconds}]}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert in audio-visual synchronization for educational content.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      return {
        ...narration,
        pausePoints: result.adjustedPausePoints || narration.pausePoints,
      };
    } catch (error) {
      logger.error('Error adjusting narration timing', { error });
      return narration;
    }
  }

  async generateComprehensionPrompts(
    narration: NarrationOutput,
    learningObjectives: string[]
  ): Promise<any[]> {
    // Generate pause-point prompts for student reflection
    const prompt = `
Generate brief comprehension prompts to display during video pauses.

Narration excerpt:
"${narration.text}"

Learning Objectives:
${learningObjectives.join('\n')}

Create prompts that:
1. Encourage reflection on just-presented content
2. Connect to learning objectives
3. Are answerable in student's head (no writing needed)
4. Take 3-5 seconds to read

Return JSON: {"prompts": [{"text": "prompt text", "timestamp": seconds}]}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert in formative assessment.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.6,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.prompts || [];
    } catch (error) {
      logger.error('Error generating comprehension prompts', { error });
      return [];
    }
  }

  getStyleRecommendation(subject: string, contentType: string): string {
    // Recommend narration style based on subject and content
    const recommendations: Record<string, Record<string, string>> = {
      history: {
        default: 'storytelling',
        'worked_example': 'professional',
      },
      science: {
        default: 'inquiry',
        'worked_example': 'professional',
        'introduction': 'enthusiastic',
      },
      mathematics: {
        default: 'professional',
        'introduction': 'conversational',
      },
      language_arts: {
        default: 'conversational',
        'storytelling_element': 'storytelling',
      },
    };

    const subjectKey = subject.toLowerCase().replace(/\s+/g, '_');
    const subjectRecs = recommendations[subjectKey] || {};

    return subjectRecs[contentType] || subjectRecs.default || 'professional';
  }
}
