import OpenAI from 'openai';
import { logger } from '../utils/logger';
import { DifficultyLevel } from '@prisma/client';

interface AssessmentInput {
  topic: string;
  subject: string;
  gradeLevel: string;
  learningObjectives: string[];
  difficulty: DifficultyLevel;
  questionCount: number;
  questionTypes: string[];
}

interface Question {
  type: string;
  question: string;
  options?: string[];
  correctAnswer: string | string[];
  explanation: string;
  points: number;
  bloomsLevel: string;
  standardAlignment?: string;
}

// Bloom's Taxonomy levels for question generation
const BLOOMS_LEVELS = {
  remember: {
    verbs: ['define', 'list', 'name', 'identify', 'recall', 'recognize'],
    description: 'Recall facts and basic concepts',
  },
  understand: {
    verbs: ['describe', 'explain', 'summarize', 'paraphrase', 'classify'],
    description: 'Explain ideas or concepts',
  },
  apply: {
    verbs: ['use', 'solve', 'demonstrate', 'apply', 'construct'],
    description: 'Use information in new situations',
  },
  analyze: {
    verbs: ['compare', 'contrast', 'examine', 'differentiate', 'organize'],
    description: 'Draw connections among ideas',
  },
  evaluate: {
    verbs: ['judge', 'critique', 'justify', 'argue', 'support'],
    description: 'Justify a decision or course of action',
  },
  create: {
    verbs: ['design', 'develop', 'formulate', 'propose', 'create'],
    description: 'Produce new or original work',
  },
};

export class AssessmentGenerator {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async generateQuestions(input: AssessmentInput): Promise<Question[]> {
    logger.info('Generating assessment questions', {
      topic: input.topic,
      count: input.questionCount,
    });

    // Distribute questions across Bloom's levels
    const levelDistribution = this.distributeBlooms(input.questionCount, input.difficulty);

    // Generate questions for each level
    const allQuestions: Question[] = [];

    for (const [level, count] of Object.entries(levelDistribution)) {
      if (count > 0) {
        const questions = await this.generateQuestionsForLevel(
          input,
          level,
          count
        );
        allQuestions.push(...questions);
      }
    }

    // Ensure we have exactly the requested number
    return allQuestions.slice(0, input.questionCount);
  }

  private distributeBlooms(
    total: number,
    difficulty: DifficultyLevel
  ): Record<string, number> {
    // Distribution varies by difficulty
    const distributions: Record<string, Record<string, number>> = {
      BEGINNER: {
        remember: 0.4,
        understand: 0.4,
        apply: 0.2,
        analyze: 0,
        evaluate: 0,
        create: 0,
      },
      INTERMEDIATE: {
        remember: 0.2,
        understand: 0.3,
        apply: 0.3,
        analyze: 0.15,
        evaluate: 0.05,
        create: 0,
      },
      ADVANCED: {
        remember: 0.1,
        understand: 0.15,
        apply: 0.25,
        analyze: 0.25,
        evaluate: 0.15,
        create: 0.1,
      },
      MIXED: {
        remember: 0.2,
        understand: 0.2,
        apply: 0.2,
        analyze: 0.2,
        evaluate: 0.1,
        create: 0.1,
      },
    };

    const dist = distributions[difficulty] || distributions.INTERMEDIATE;
    const result: Record<string, number> = {};

    let assigned = 0;
    const entries = Object.entries(dist);

    for (let i = 0; i < entries.length; i++) {
      const [level, ratio] = entries[i];
      if (i === entries.length - 1) {
        result[level] = total - assigned; // Assign remainder to last
      } else {
        result[level] = Math.round(total * ratio);
        assigned += result[level];
      }
    }

    return result;
  }

  private async generateQuestionsForLevel(
    input: AssessmentInput,
    bloomsLevel: string,
    count: number
  ): Promise<Question[]> {
    const levelInfo = BLOOMS_LEVELS[bloomsLevel as keyof typeof BLOOMS_LEVELS];

    const prompt = `
Generate ${count} assessment questions for the following educational content.

Topic: ${input.topic}
Subject: ${input.subject}
Grade Level: ${input.gradeLevel}

Learning Objectives:
${input.learningObjectives.map((obj, i) => `${i + 1}. ${obj}`).join('\n')}

Bloom's Taxonomy Level: ${bloomsLevel}
- Description: ${levelInfo.description}
- Action Verbs: ${levelInfo.verbs.join(', ')}

Question Types Allowed: ${input.questionTypes.join(', ')}

For each question, provide:
1. type: multiple_choice, short_answer, true_false, fill_blank, or discussion
2. question: the question text
3. options: array of options (for multiple choice, 4 options with 1 correct)
4. correctAnswer: the correct answer
5. explanation: why the answer is correct
6. points: point value (1-5 based on complexity)

Return JSON:
{
  "questions": [
    {
      "type": "...",
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctAnswer": "...",
      "explanation": "...",
      "points": 1
    }
  ]
}

Important:
- Questions must be grade-appropriate
- Multiple choice should have plausible distractors
- Explanations should be educational
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert assessment developer following best practices in educational measurement.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      const questions = result.questions || [];

      // Add Bloom's level to each question
      return questions.map((q: Question) => ({
        ...q,
        bloomsLevel,
      }));
    } catch (error) {
      logger.error('Error generating questions', { error, bloomsLevel });
      return [];
    }
  }

  async generateRetrievalPractice(
    topic: string,
    keyPoints: string[],
    gradeLevel: string
  ): Promise<any[]> {
    // Generate quick recall questions for spaced retrieval
    const prompt = `
Generate quick retrieval practice questions for spaced repetition during video.

Topic: ${topic}
Key Points: ${keyPoints.join(', ')}
Grade Level: ${gradeLevel}

Create 3-5 quick recall questions that:
1. Can be answered mentally in 3-5 seconds
2. Reinforce key concepts
3. Build on previously covered material

Return JSON:
{
  "retrievalQuestions": [
    {
      "question": "Quick question text",
      "answer": "Expected answer",
      "relatedKeyPoint": "Which key point it reinforces"
    }
  ]
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert in retrieval practice and spaced learning.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.6,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.retrievalQuestions || [];
    } catch (error) {
      logger.error('Error generating retrieval practice', { error });
      return [];
    }
  }

  async exportAssessment(assessment: any, format: string): Promise<any> {
    const questions = assessment.questions as Question[];

    switch (format.toLowerCase()) {
      case 'csv':
        return this.exportToCSV(questions);

      case 'qti':
        return this.exportToQTI(questions);

      case 'kahoot':
        return this.exportToKahoot(questions);

      case 'quizizz':
        return this.exportToQuizizz(questions);

      default:
        return { format: 'json', data: questions };
    }
  }

  private exportToCSV(questions: Question[]): any {
    const headers = ['Type', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer', 'Explanation', 'Points'];

    const rows = questions.map(q => {
      const options = q.options || ['', '', '', ''];
      return [
        q.type,
        q.question,
        options[0] || '',
        options[1] || '',
        options[2] || '',
        options[3] || '',
        Array.isArray(q.correctAnswer) ? q.correctAnswer.join('; ') : q.correctAnswer,
        q.explanation,
        q.points.toString(),
      ];
    });

    const csv = [headers, ...rows]
      .map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');

    return {
      format: 'csv',
      content: csv,
      filename: 'assessment.csv',
    };
  }

  private exportToQTI(questions: Question[]): any {
    // QTI (Question and Test Interoperability) XML format
    const items = questions.map((q, i) => {
      if (q.type === 'multiple_choice') {
        return `
          <item ident="q${i + 1}">
            <presentation>
              <material><mattext>${q.question}</mattext></material>
              <response_lid ident="response1" rcardinality="Single">
                <render_choice>
                  ${q.options?.map((opt, j) => `
                    <response_label ident="opt${j}">
                      <material><mattext>${opt}</mattext></material>
                    </response_label>
                  `).join('')}
                </render_choice>
              </response_lid>
            </presentation>
            <resprocessing>
              <outcomes><decvar varname="SCORE" vartype="Integer" minvalue="0" maxvalue="${q.points}"/></outcomes>
              <respcondition>
                <conditionvar><varequal respident="response1">${q.correctAnswer}</varequal></conditionvar>
                <setvar action="Set" varname="SCORE">${q.points}</setvar>
              </respcondition>
            </resprocessing>
          </item>
        `;
      }
      return '';
    });

    const qti = `<?xml version="1.0" encoding="UTF-8"?>
<questestinterop>
  <assessment ident="assessment1">
    <section ident="section1">
      ${items.join('')}
    </section>
  </assessment>
</questestinterop>`;

    return {
      format: 'qti',
      content: qti,
      filename: 'assessment.xml',
    };
  }

  private exportToKahoot(questions: Question[]): any {
    // Kahoot format
    const kahootQuestions = questions
      .filter(q => q.type === 'multiple_choice')
      .map(q => ({
        question: q.question,
        answers: q.options?.map(opt => ({
          answer: opt,
          correct: opt === q.correctAnswer,
        })),
        timeLimit: 30,
        points: true,
      }));

    return {
      format: 'kahoot',
      content: JSON.stringify({
        title: 'Assessment Quiz',
        questions: kahootQuestions,
      }, null, 2),
      filename: 'kahoot_quiz.json',
    };
  }

  private exportToQuizizz(questions: Question[]): any {
    // Quizizz format
    const quizizzQuestions = questions
      .filter(q => q.type === 'multiple_choice')
      .map(q => ({
        structure: {
          query: q.question,
          options: q.options?.map(opt => ({
            text: opt,
            isCorrect: opt === q.correctAnswer,
          })),
          explain: q.explanation,
        },
        type: 'MCQ',
      }));

    return {
      format: 'quizizz',
      content: JSON.stringify({
        name: 'Assessment Quiz',
        questions: quizizzQuestions,
      }, null, 2),
      filename: 'quizizz_quiz.json',
    };
  }

  async analyzeQuestionQuality(questions: Question[]): Promise<any> {
    // Analyze questions for quality metrics
    const analysis = {
      totalQuestions: questions.length,
      byType: {} as Record<string, number>,
      byBlooms: {} as Record<string, number>,
      averagePoints: 0,
      qualityIndicators: [] as string[],
      suggestions: [] as string[],
    };

    // Count by type and Bloom's
    for (const q of questions) {
      analysis.byType[q.type] = (analysis.byType[q.type] || 0) + 1;
      analysis.byBlooms[q.bloomsLevel] = (analysis.byBlooms[q.bloomsLevel] || 0) + 1;
      analysis.averagePoints += q.points;
    }

    analysis.averagePoints /= questions.length;

    // Quality indicators
    const bloomsCount = Object.keys(analysis.byBlooms).length;
    if (bloomsCount >= 4) {
      analysis.qualityIndicators.push('Good cognitive level variety');
    } else {
      analysis.suggestions.push('Consider adding questions at different cognitive levels');
    }

    const typeCount = Object.keys(analysis.byType).length;
    if (typeCount >= 3) {
      analysis.qualityIndicators.push('Good question type variety');
    } else {
      analysis.suggestions.push('Consider using more question types');
    }

    return analysis;
  }
}
