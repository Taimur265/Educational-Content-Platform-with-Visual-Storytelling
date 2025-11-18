import OpenAI from 'openai';
import { prisma } from '../server';
import { logger } from '../utils/logger';
import { PatternCategory, DifficultyLevel } from '@prisma/client';

interface PatternStage {
  name: string;
  duration: number; // in seconds
  description: string;
  visualFocus: string;
  narrationGuidance: string;
  interactivityOptions?: string[];
}

interface PedagogicalStructure {
  pattern: string;
  stages: PatternStage[];
  totalDuration: number;
  transitions: string[];
  pausePoints: number[];
}

interface ContentStructureInput {
  topic: string;
  subject: string;
  gradeLevel: string;
  learningObjectives: string[];
  duration: number;
  difficulty: DifficultyLevel;
  includeAssessment?: boolean;
}

// Pre-defined pedagogical patterns based on research
const PEDAGOGICAL_PATTERNS: Record<string, PatternStage[]> = {
  DIRECT_INSTRUCTION: [
    {
      name: 'Hook/Engagement',
      duration: 15,
      description: 'Capture attention with a question, scenario, or surprising fact',
      visualFocus: 'Engaging imagery or real-world connection',
      narrationGuidance: 'Enthusiastic, question-posing tone',
    },
    {
      name: 'Learning Objective',
      duration: 10,
      description: 'Clearly state what students will learn',
      visualFocus: 'Text overlay with objectives',
      narrationGuidance: 'Clear, direct statement',
    },
    {
      name: 'Activate Prior Knowledge',
      duration: 20,
      description: 'Connect to what students already know',
      visualFocus: 'Visual bridge from familiar to new',
      narrationGuidance: 'Questioning, connecting tone',
    },
    {
      name: 'Concept Introduction',
      duration: 45,
      description: 'Present new information clearly',
      visualFocus: 'Key diagrams, animations, demonstrations',
      narrationGuidance: 'Clear, measured pacing',
    },
    {
      name: 'Worked Example',
      duration: 40,
      description: 'Demonstrate application step-by-step',
      visualFocus: 'Step-by-step visual walkthrough',
      narrationGuidance: 'Think-aloud, explaining reasoning',
    },
    {
      name: 'Check for Understanding',
      duration: 20,
      description: 'Pause for reflection or practice',
      visualFocus: 'Question prompt with pause',
      narrationGuidance: 'Pause after question',
      interactivityOptions: ['pause_prompt', 'reflection_question'],
    },
    {
      name: 'Summary',
      duration: 15,
      description: 'Recap key points',
      visualFocus: 'Visual summary of main concepts',
      narrationGuidance: 'Reinforcing, conclusive tone',
    },
  ],

  INQUIRY_BASED: [
    {
      name: 'Phenomenon/Question',
      duration: 20,
      description: 'Present puzzling phenomenon or question',
      visualFocus: 'Real-world footage or simulation',
      narrationGuidance: 'Wonder-inducing, curious tone',
    },
    {
      name: 'Initial Ideas',
      duration: 15,
      description: 'Prompt student hypotheses',
      visualFocus: 'Space for thinking',
      narrationGuidance: 'Open-ended questioning',
      interactivityOptions: ['hypothesis_prompt', 'prediction_pause'],
    },
    {
      name: 'Investigation',
      duration: 60,
      description: 'Explore evidence and data',
      visualFocus: 'Data, experiments, observations',
      narrationGuidance: 'Guiding discovery, not telling',
    },
    {
      name: 'Pattern Recognition',
      duration: 25,
      description: 'Help identify patterns in evidence',
      visualFocus: 'Highlighting patterns in data',
      narrationGuidance: 'Questioning patterns observed',
    },
    {
      name: 'Explanation Development',
      duration: 30,
      description: 'Build conceptual explanation',
      visualFocus: 'Model building, concept mapping',
      narrationGuidance: 'Scaffolding understanding',
    },
    {
      name: 'Reflection',
      duration: 15,
      description: 'Connect back to initial question',
      visualFocus: 'Return to opening phenomenon',
      narrationGuidance: 'Sense-making, connecting',
    },
  ],

  WORKED_EXAMPLE: [
    {
      name: 'Problem Presentation',
      duration: 15,
      description: 'Present the problem to solve',
      visualFocus: 'Clear problem statement',
      narrationGuidance: 'Reading problem clearly',
    },
    {
      name: 'Strategy Selection',
      duration: 20,
      description: 'Explain approach and why',
      visualFocus: 'Strategy visualization',
      narrationGuidance: 'Think-aloud reasoning',
    },
    {
      name: 'Step-by-Step Solution',
      duration: 60,
      description: 'Work through solution with explanation',
      visualFocus: 'Each step clearly shown',
      narrationGuidance: 'Explaining each step\'s purpose',
    },
    {
      name: 'Error Anticipation',
      duration: 20,
      description: 'Address common mistakes',
      visualFocus: 'Show wrong approach and correction',
      narrationGuidance: 'Warning and correction',
    },
    {
      name: 'Solution Verification',
      duration: 15,
      description: 'Check answer makes sense',
      visualFocus: 'Verification process',
      narrationGuidance: 'Modeling self-checking',
    },
    {
      name: 'Practice Prompt',
      duration: 15,
      description: 'Similar problem for practice',
      visualFocus: 'New problem displayed',
      narrationGuidance: 'Encouraging independent try',
      interactivityOptions: ['practice_pause', 'similar_problem'],
    },
  ],

  CONCEPT_ATTAINMENT: [
    {
      name: 'Positive Examples',
      duration: 30,
      description: 'Show examples that fit the concept',
      visualFocus: 'Clear positive examples',
      narrationGuidance: '"This IS an example of..."',
    },
    {
      name: 'Negative Examples',
      duration: 25,
      description: 'Show non-examples',
      visualFocus: 'Clear non-examples',
      narrationGuidance: '"This is NOT an example because..."',
    },
    {
      name: 'Attribute Identification',
      duration: 30,
      description: 'Identify defining characteristics',
      visualFocus: 'Highlighting key attributes',
      narrationGuidance: 'Guiding attribute discovery',
    },
    {
      name: 'Definition Construction',
      duration: 20,
      description: 'Build concept definition',
      visualFocus: 'Definition emerging from attributes',
      narrationGuidance: 'Synthesizing understanding',
    },
    {
      name: 'New Example Testing',
      duration: 20,
      description: 'Test understanding with new cases',
      visualFocus: 'New examples to classify',
      narrationGuidance: 'Prompting application',
      interactivityOptions: ['classification_prompt'],
    },
  ],

  STORYTELLING: [
    {
      name: 'Setting & Context',
      duration: 20,
      description: 'Establish historical/scientific context',
      visualFocus: 'Immersive setting visuals',
      narrationGuidance: 'Narrative, scene-setting tone',
    },
    {
      name: 'Characters/Key Figures',
      duration: 25,
      description: 'Introduce people involved',
      visualFocus: 'Portraits, humanizing details',
      narrationGuidance: 'Personal, relatable descriptions',
    },
    {
      name: 'Challenge/Conflict',
      duration: 30,
      description: 'Present the problem or question faced',
      visualFocus: 'Dramatic visualization of challenge',
      narrationGuidance: 'Building tension, stakes',
    },
    {
      name: 'Journey/Process',
      duration: 45,
      description: 'Show the process of discovery/resolution',
      visualFocus: 'Journey through events',
      narrationGuidance: 'Maintaining narrative momentum',
    },
    {
      name: 'Resolution/Discovery',
      duration: 25,
      description: 'Reveal the outcome or understanding',
      visualFocus: 'Climactic reveal',
      narrationGuidance: 'Satisfying conclusion',
    },
    {
      name: 'Significance',
      duration: 20,
      description: 'Connect to broader importance',
      visualFocus: 'Modern connections, legacy',
      narrationGuidance: 'Reflective, connecting to today',
    },
  ],
};

export class PedagogicalPatternsEngine {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async selectPattern(input: ContentStructureInput): Promise<string> {
    // Use AI to select the most appropriate pattern
    const prompt = `
Select the most appropriate pedagogical pattern for this educational content.

Topic: ${input.topic}
Subject: ${input.subject}
Grade Level: ${input.gradeLevel}
Duration: ${input.duration} seconds
Difficulty: ${input.difficulty}

Learning Objectives:
${input.learningObjectives.map((obj, i) => `${i + 1}. ${obj}`).join('\n')}

Available patterns:
1. DIRECT_INSTRUCTION - Best for explicit concept teaching
2. INQUIRY_BASED - Best for science discovery and investigation
3. WORKED_EXAMPLE - Best for procedural/mathematical content
4. CONCEPT_ATTAINMENT - Best for classification and definition
5. STORYTELLING - Best for historical events and narrative content

Return JSON with the selected pattern and reasoning.
Format: {"pattern": "PATTERN_NAME", "reasoning": "..."}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are a pedagogical design expert. Return only valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.pattern || 'DIRECT_INSTRUCTION';
    } catch (error) {
      logger.error('Error selecting pedagogical pattern', { error });
      return 'DIRECT_INSTRUCTION';
    }
  }

  async generateStructure(input: ContentStructureInput): Promise<PedagogicalStructure> {
    // Select appropriate pattern
    const patternName = await this.selectPattern(input);
    const basePattern = PEDAGOGICAL_PATTERNS[patternName] || PEDAGOGICAL_PATTERNS.DIRECT_INSTRUCTION;

    // Scale stages to fit requested duration
    const scaledStages = this.scaleTooDuration(basePattern, input.duration);

    // Customize stages for specific content
    const customizedStages = await this.customizeStages(
      scaledStages,
      input
    );

    // Identify pause points
    const pausePoints = this.identifyPausePoints(customizedStages);

    // Generate transitions
    const transitions = this.generateTransitions(customizedStages);

    return {
      pattern: patternName,
      stages: customizedStages,
      totalDuration: customizedStages.reduce((sum, s) => sum + s.duration, 0),
      transitions,
      pausePoints,
    };
  }

  private scaleTooDuration(stages: PatternStage[], targetDuration: number): PatternStage[] {
    const currentTotal = stages.reduce((sum, s) => sum + s.duration, 0);
    const scaleFactor = targetDuration / currentTotal;

    return stages.map(stage => ({
      ...stage,
      duration: Math.round(stage.duration * scaleFactor),
    }));
  }

  private async customizeStages(
    stages: PatternStage[],
    input: ContentStructureInput
  ): Promise<PatternStage[]> {
    const prompt = `
Customize these pedagogical stages for the specific content.

Topic: ${input.topic}
Subject: ${input.subject}
Grade Level: ${input.gradeLevel}
Difficulty: ${input.difficulty}

Learning Objectives:
${input.learningObjectives.join('\n')}

Stages to customize:
${JSON.stringify(stages, null, 2)}

For each stage, provide specific:
1. description - tailored to this topic
2. visualFocus - specific visual elements for this content
3. narrationGuidance - specific narration approach

Return as JSON array of customized stages with same structure.
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an instructional designer. Return only valid JSON.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.6,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.stages || stages;
    } catch (error) {
      logger.error('Error customizing stages', { error });
      return stages;
    }
  }

  private identifyPausePoints(stages: PatternStage[]): number[] {
    const pausePoints: number[] = [];
    let currentTime = 0;

    stages.forEach(stage => {
      currentTime += stage.duration;

      // Add pause points at stages with interactivity or checks
      if (
        stage.interactivityOptions ||
        stage.name.toLowerCase().includes('check') ||
        stage.name.toLowerCase().includes('practice') ||
        stage.name.toLowerCase().includes('reflection')
      ) {
        pausePoints.push(currentTime);
      }
    });

    return pausePoints;
  }

  private generateTransitions(stages: PatternStage[]): string[] {
    const transitions: string[] = [];

    for (let i = 0; i < stages.length - 1; i++) {
      const from = stages[i];
      const to = stages[i + 1];

      transitions.push(
        `Transition from "${from.name}" to "${to.name}": Bridge the ${from.visualFocus} to ${to.visualFocus}`
      );
    }

    return transitions;
  }

  async getPatternLibrary(): Promise<any> {
    // Return available patterns from database or defaults
    const dbPatterns = await prisma.pedagogicalPattern.findMany({
      orderBy: { category: 'asc' },
    });

    if (dbPatterns.length > 0) {
      return dbPatterns;
    }

    // Return default patterns
    return Object.entries(PEDAGOGICAL_PATTERNS).map(([name, stages]) => ({
      name,
      stages,
      description: this.getPatternDescription(name),
    }));
  }

  private getPatternDescription(name: string): string {
    const descriptions: Record<string, string> = {
      DIRECT_INSTRUCTION: 'Structured presentation of new content with clear examples and guided practice',
      INQUIRY_BASED: 'Student-driven discovery through investigation of phenomena and evidence',
      WORKED_EXAMPLE: 'Step-by-step demonstration of problem-solving processes',
      CONCEPT_ATTAINMENT: 'Building understanding through examples and non-examples',
      STORYTELLING: 'Narrative-driven exploration of events, discoveries, or processes',
    };
    return descriptions[name] || 'Custom pedagogical pattern';
  }

  async suggestRetrievalMoments(
    stages: PatternStage[],
    learningObjectives: string[]
  ): Promise<any[]> {
    const retrievalMoments: any[] = [];
    let currentTime = 0;

    stages.forEach((stage, index) => {
      currentTime += stage.duration;

      // Add retrieval moment after substantial content stages
      if (
        index > 1 &&
        stage.duration > 30 &&
        !stage.name.toLowerCase().includes('summary')
      ) {
        retrievalMoments.push({
          timestamp: currentTime,
          type: 'quick_recall',
          prompt: `Brief recall: What was the key point about ${stage.name.toLowerCase()}?`,
          duration: 5,
        });
      }
    });

    return retrievalMoments;
  }
}
