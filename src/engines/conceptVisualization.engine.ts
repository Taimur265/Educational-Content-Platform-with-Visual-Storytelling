import OpenAI from 'openai';
import { prisma } from '../server';
import { logger } from '../utils/logger';
import { DifficultyLevel } from '@prisma/client';

interface VisualizationSpec {
  concept: string;
  visualType: string;
  description: string;
  keyElements: VisualElement[];
  colorGuidance: string;
  animationNotes: string;
  accessibilityNotes: string;
}

interface VisualElement {
  name: string;
  type: 'object' | 'label' | 'arrow' | 'highlight' | 'animation' | 'chart';
  description: string;
  position?: string;
  motion?: string;
}

interface ConceptInput {
  concept: string;
  subject: string;
  gradeLevel: string;
  difficulty: DifficultyLevel;
  context?: string;
}

// Visual metaphor library for abstract concepts
const VISUAL_METAPHORS: Record<string, Record<string, any>> = {
  'electron orbitals': {
    beginner: {
      metaphor: 'Cloud around nucleus',
      description: 'Fuzzy cloud showing where electrons are likely to be found',
      avoid: 'Bohr model orbits (creates misconception)',
    },
    intermediate: {
      metaphor: 'Probability density cloud',
      description: '3D probability density with color intensity showing likelihood',
    },
    advanced: {
      metaphor: 'Wave function visualization',
      description: 'Mathematical wave function shapes with phase coloring',
    },
  },
  'supply and demand': {
    beginner: {
      metaphor: 'Balance scale',
      description: 'Scale with products on one side, money/desire on other',
    },
    intermediate: {
      metaphor: 'Intersecting curves',
      description: 'Classic supply/demand curves with shifting animations',
    },
    advanced: {
      metaphor: 'Dynamic market simulation',
      description: 'Agent-based visualization showing individual transactions',
    },
  },
  'cellular respiration': {
    beginner: {
      metaphor: 'Factory with inputs/outputs',
      description: 'Cell as factory: glucose and oxygen in, energy and CO2 out',
    },
    intermediate: {
      metaphor: 'Energy conversion chain',
      description: 'Three-stage process showing glycolysis, Krebs, ETC',
    },
    advanced: {
      metaphor: 'Molecular machinery',
      description: 'ATP synthase rotation, electron transport chain proteins',
    },
  },
  'natural selection': {
    beginner: {
      metaphor: 'Sorting game',
      description: 'Environmental filter selecting beneficial traits',
    },
    intermediate: {
      metaphor: 'Population simulation',
      description: 'Multiple generations showing trait frequency changes',
    },
    advanced: {
      metaphor: 'Fitness landscape',
      description: '3D adaptive landscape with population movement',
    },
  },
};

export class ConceptVisualizationTranslator {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async translateConcept(input: ConceptInput): Promise<VisualizationSpec> {
    logger.info('Translating concept to visualization', { input });

    // Check for pre-defined visualizations
    const storedViz = await this.getStoredVisualization(input.concept, input.subject);
    if (storedViz) {
      return this.adaptToDifficulty(storedViz, input.difficulty);
    }

    // Check metaphor library
    const metaphor = this.getMetaphor(input.concept, input.difficulty);

    // Generate visualization spec using AI
    return this.generateVisualizationSpec(input, metaphor);
  }

  private async getStoredVisualization(concept: string, subject: string): Promise<any | null> {
    const viz = await prisma.conceptVisualization.findUnique({
      where: {
        concept_subject: { concept, subject },
      },
    });

    return viz;
  }

  private getMetaphor(concept: string, difficulty: DifficultyLevel): any | null {
    const conceptLower = concept.toLowerCase();

    for (const [key, metaphors] of Object.entries(VISUAL_METAPHORS)) {
      if (conceptLower.includes(key) || key.includes(conceptLower)) {
        const level = difficulty === 'BEGINNER' ? 'beginner' :
          difficulty === 'ADVANCED' ? 'advanced' : 'intermediate';
        return metaphors[level] || metaphors.intermediate;
      }
    }

    return null;
  }

  private adaptToDifficulty(viz: any, difficulty: DifficultyLevel): VisualizationSpec {
    const versionKey = difficulty === 'BEGINNER' ? 'beginnerVersion' :
      difficulty === 'ADVANCED' ? 'advancedVersion' : 'intermediateVersion';

    const version = viz[versionKey] || viz.intermediateVersion;

    return {
      concept: viz.concept,
      visualType: viz.visualType,
      description: version.description || viz.visualDescription,
      keyElements: version.keyElements || viz.keyElements,
      colorGuidance: version.colorGuidance || 'Use high contrast, colorblind-friendly palette',
      animationNotes: version.animationNotes || '',
      accessibilityNotes: 'Include audio descriptions of all visual elements',
    };
  }

  private async generateVisualizationSpec(
    input: ConceptInput,
    metaphor: any | null
  ): Promise<VisualizationSpec> {
    const prompt = `
Create a detailed visualization specification for this educational concept.

Concept: ${input.concept}
Subject: ${input.subject}
Grade Level: ${input.gradeLevel}
Difficulty: ${input.difficulty}
${input.context ? `Context: ${input.context}` : ''}
${metaphor ? `Suggested metaphor: ${metaphor.metaphor} - ${metaphor.description}` : ''}

Design a visualization that:
1. Accurately represents the concept
2. Is appropriate for the difficulty level
3. Uses effective visual metaphors
4. Is accessible and clear

Return JSON with:
{
  "concept": "the concept",
  "visualType": "diagram|animation|simulation|comparison|process|timeline",
  "description": "overall visual description",
  "keyElements": [
    {
      "name": "element name",
      "type": "object|label|arrow|highlight|animation|chart",
      "description": "what it represents and looks like",
      "position": "where in the frame",
      "motion": "any movement/animation"
    }
  ],
  "colorGuidance": "color scheme and meaning",
  "animationNotes": "timing and sequence notes",
  "accessibilityNotes": "how to make accessible"
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert educational visualization designer with deep knowledge of cognitive load theory and multimedia learning principles.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      return {
        concept: result.concept || input.concept,
        visualType: result.visualType || 'diagram',
        description: result.description || '',
        keyElements: result.keyElements || [],
        colorGuidance: result.colorGuidance || 'High contrast, accessible colors',
        animationNotes: result.animationNotes || '',
        accessibilityNotes: result.accessibilityNotes || 'Provide audio descriptions',
      };
    } catch (error) {
      logger.error('Error generating visualization spec', { error });
      return this.getDefaultVisualization(input);
    }
  }

  private getDefaultVisualization(input: ConceptInput): VisualizationSpec {
    return {
      concept: input.concept,
      visualType: 'diagram',
      description: `Visual representation of ${input.concept}`,
      keyElements: [
        {
          name: 'Main concept',
          type: 'object',
          description: `Central element representing ${input.concept}`,
          position: 'center',
        },
        {
          name: 'Labels',
          type: 'label',
          description: 'Key terms and definitions',
          position: 'around main element',
        },
      ],
      colorGuidance: 'Use subject-appropriate color scheme with good contrast',
      animationNotes: 'Reveal elements progressively',
      accessibilityNotes: 'Include text descriptions for all visual elements',
    };
  }

  async generateMultipleRepresentations(input: ConceptInput): Promise<VisualizationSpec[]> {
    // Generate same concept in multiple visual formats
    const types = ['diagram', 'animation', 'real-world example'];
    const representations: VisualizationSpec[] = [];

    for (const type of types) {
      const spec = await this.generateVisualizationSpec(
        { ...input, context: `Create as a ${type}` },
        null
      );
      representations.push({ ...spec, visualType: type });
    }

    return representations;
  }

  async suggestVisualScaffolding(
    concept: string,
    subject: string,
    duration: number
  ): Promise<any[]> {
    const prompt = `
Design visual scaffolding for teaching this concept progressively.

Concept: ${concept}
Subject: ${subject}
Duration: ${duration} seconds

Create a progression from simple to complex visualization.
Each stage should build on the previous.

Return JSON:
{
  "stages": [
    {
      "timestamp": 0,
      "visualComplexity": "simplified",
      "elements": ["list of visible elements"],
      "newElements": ["elements added this stage"],
      "narrationFocus": "what to emphasize"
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
            content: 'You are an expert in scaffolded visual learning.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.6,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.stages || [];
    } catch (error) {
      logger.error('Error generating scaffolding', { error });
      return [];
    }
  }

  async translateToVideoPrompt(spec: VisualizationSpec): Promise<string> {
    // Convert visualization spec to a prompt for video generation AI
    const elementDescriptions = spec.keyElements
      .map(e => `${e.name}: ${e.description}${e.motion ? ` (${e.motion})` : ''}`)
      .join('. ');

    return `
Educational visualization: ${spec.description}

Visual style: ${spec.visualType}
Elements: ${elementDescriptions}
Colors: ${spec.colorGuidance}
Animation: ${spec.animationNotes}

Create a clear, educational visual that accurately represents ${spec.concept}.
Style should be professional and appropriate for educational content.
    `.trim();
  }

  async storeVisualization(
    concept: string,
    subject: string,
    spec: VisualizationSpec,
    difficulty: DifficultyLevel
  ): Promise<void> {
    const versionKey = difficulty === 'BEGINNER' ? 'beginnerVersion' :
      difficulty === 'ADVANCED' ? 'advancedVersion' : 'intermediateVersion';

    await prisma.conceptVisualization.upsert({
      where: {
        concept_subject: { concept, subject },
      },
      update: {
        [versionKey]: spec,
      },
      create: {
        concept,
        subject,
        visualType: spec.visualType,
        visualDescription: spec.description,
        keyElements: spec.keyElements,
        [versionKey]: spec,
        commonMisconceptions: [],
        relatedConcepts: [],
      },
    });
  }
}
