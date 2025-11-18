import OpenAI from 'openai';
import { logger } from '../utils/logger';
import { DifficultyLevel } from '@prisma/client';
import { PedagogicalPatternsEngine } from './pedagogicalPatterns.engine';
import { ConceptVisualizationTranslator } from './conceptVisualization.engine';
import { AdaptiveDifficultyEngine } from './adaptiveDifficulty.engine';
import { NarrationEngine } from './narration.engine';

interface ContentInput {
  topic: string;
  subject: string;
  gradeLevel: string;
  learningObjectives: string[];
  duration: number;
  difficulty: DifficultyLevel;
  visualStyle: string;
  narrationStyle: string;
}

interface Scene {
  id: string;
  type: string;
  startTime: number;
  duration: number;
  content: SceneContent;
  visualSpec: any;
  narration: NarrationSpec;
  transitions: TransitionSpec;
}

interface SceneContent {
  title: string;
  mainConcept: string;
  keyPoints: string[];
  visualElements: any[];
}

interface NarrationSpec {
  text: string;
  pace: string;
  tone: string;
  pausePoints: number[];
  emphasis: string[];
}

interface TransitionSpec {
  type: string;
  duration: number;
  description: string;
}

interface ContentPreview {
  structure: any;
  scenes: ScenePreview[];
  totalDuration: number;
  estimatedGenerationTime: number;
}

interface ScenePreview {
  title: string;
  duration: number;
  description: string;
  visualType: string;
}

export class ContentOrchestrator {
  private openai: OpenAI;
  private pedagogicalEngine: PedagogicalPatternsEngine;
  private visualizationEngine: ConceptVisualizationTranslator;
  private difficultyEngine: AdaptiveDifficultyEngine;
  private narrationEngine: NarrationEngine;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
    this.pedagogicalEngine = new PedagogicalPatternsEngine();
    this.visualizationEngine = new ConceptVisualizationTranslator();
    this.difficultyEngine = new AdaptiveDifficultyEngine();
    this.narrationEngine = new NarrationEngine();
  }

  async generatePreview(input: ContentInput): Promise<ContentPreview> {
    logger.info('Generating content preview', { topic: input.topic });

    // Get pedagogical structure
    const structure = await this.pedagogicalEngine.generateStructure({
      topic: input.topic,
      subject: input.subject,
      gradeLevel: input.gradeLevel,
      learningObjectives: input.learningObjectives,
      duration: input.duration,
      difficulty: input.difficulty,
    });

    // Generate scene previews
    const scenes: ScenePreview[] = structure.stages.map((stage, index) => ({
      title: stage.name,
      duration: stage.duration,
      description: stage.description,
      visualType: this.inferVisualType(stage, input.subject),
    }));

    return {
      structure,
      scenes,
      totalDuration: structure.totalDuration,
      estimatedGenerationTime: Math.ceil(input.duration / 30) * 60, // rough estimate in seconds
    };
  }

  async orchestrateContent(input: ContentInput): Promise<Scene[]> {
    logger.info('Orchestrating full content', { topic: input.topic });

    // Step 1: Get pedagogical structure
    const structure = await this.pedagogicalEngine.generateStructure({
      topic: input.topic,
      subject: input.subject,
      gradeLevel: input.gradeLevel,
      learningObjectives: input.learningObjectives,
      duration: input.duration,
      difficulty: input.difficulty,
    });

    // Step 2: Generate detailed scene content
    const scenes: Scene[] = [];
    let currentTime = 0;

    for (let i = 0; i < structure.stages.length; i++) {
      const stage = structure.stages[i];

      // Generate scene content
      const sceneContent = await this.generateSceneContent(
        stage,
        input,
        i === 0, // isFirst
        i === structure.stages.length - 1 // isLast
      );

      // Get visualization spec
      const visualSpec = await this.visualizationEngine.translateConcept({
        concept: sceneContent.mainConcept,
        subject: input.subject,
        gradeLevel: input.gradeLevel,
        difficulty: input.difficulty,
        context: stage.name,
      });

      // Generate narration
      const narration = await this.narrationEngine.generateNarration({
        content: sceneContent,
        style: input.narrationStyle,
        duration: stage.duration,
        gradeLevel: input.gradeLevel,
      });

      // Define transitions
      const transition = this.createTransition(
        i > 0 ? structure.stages[i - 1] : null,
        stage
      );

      scenes.push({
        id: `scene-${i + 1}`,
        type: stage.name,
        startTime: currentTime,
        duration: stage.duration,
        content: sceneContent,
        visualSpec,
        narration,
        transitions: transition,
      });

      currentTime += stage.duration;
    }

    // Step 3: Add pause points and retrieval moments
    const enhancedScenes = await this.addInteractiveElements(scenes, input);

    return enhancedScenes;
  }

  private async generateSceneContent(
    stage: any,
    input: ContentInput,
    isFirst: boolean,
    isLast: boolean
  ): Promise<SceneContent> {
    const prompt = `
Generate detailed content for this scene in an educational video.

Topic: ${input.topic}
Subject: ${input.subject}
Grade Level: ${input.gradeLevel}

Scene Type: ${stage.name}
Duration: ${stage.duration} seconds
Visual Focus: ${stage.visualFocus}

Learning Objectives:
${input.learningObjectives.map((obj, i) => `${i + 1}. ${obj}`).join('\n')}

${isFirst ? 'This is the opening scene - create an engaging hook.' : ''}
${isLast ? 'This is the closing scene - summarize key takeaways.' : ''}

Return JSON:
{
  "title": "scene title",
  "mainConcept": "central concept for this scene",
  "keyPoints": ["point 1", "point 2", ...],
  "visualElements": [
    {
      "element": "element name",
      "description": "what it shows",
      "timing": "when it appears"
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
            content: 'You are an expert educational content designer.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      return {
        title: result.title || stage.name,
        mainConcept: result.mainConcept || input.topic,
        keyPoints: result.keyPoints || [],
        visualElements: result.visualElements || [],
      };
    } catch (error) {
      logger.error('Error generating scene content', { error });
      return {
        title: stage.name,
        mainConcept: input.topic,
        keyPoints: [],
        visualElements: [],
      };
    }
  }

  private createTransition(prevStage: any | null, currentStage: any): TransitionSpec {
    if (!prevStage) {
      return {
        type: 'fade_in',
        duration: 1,
        description: 'Fade in from black',
      };
    }

    // Determine appropriate transition based on stage types
    const transitionTypes: Record<string, string> = {
      'concept_to_example': 'zoom_in',
      'example_to_practice': 'slide',
      'default': 'crossfade',
    };

    const key = `${prevStage.name.toLowerCase()}_to_${currentStage.name.toLowerCase()}`;

    return {
      type: transitionTypes[key] || transitionTypes.default,
      duration: 0.5,
      description: `Transition from ${prevStage.name} to ${currentStage.name}`,
    };
  }

  private async addInteractiveElements(
    scenes: Scene[],
    input: ContentInput
  ): Promise<Scene[]> {
    // Add pause points
    const pausePointScenes = ['Check for Understanding', 'Practice Prompt', 'Reflection'];

    for (const scene of scenes) {
      if (pausePointScenes.some(p => scene.type.includes(p))) {
        scene.narration.pausePoints.push(scene.startTime + scene.duration - 3);
      }
    }

    // Add retrieval practice moments
    if (scenes.length > 3) {
      const retrievalMoments = await this.pedagogicalEngine.suggestRetrievalMoments(
        scenes.map(s => ({
          name: s.type,
          duration: s.duration,
          description: s.content.title,
          visualFocus: '',
          narrationGuidance: '',
        })),
        input.learningObjectives
      );

      // Embed retrieval moments into scenes
      for (const moment of retrievalMoments) {
        const scene = scenes.find(
          s => s.startTime <= moment.timestamp && s.startTime + s.duration > moment.timestamp
        );
        if (scene) {
          scene.narration.pausePoints.push(moment.timestamp);
        }
      }
    }

    return scenes;
  }

  private inferVisualType(stage: any, subject: string): string {
    const visualTypeMap: Record<string, string> = {
      'Hook': 'real_world_footage',
      'Concept Introduction': 'animated_diagram',
      'Worked Example': 'step_by_step_animation',
      'Investigation': 'simulation',
      'Summary': 'infographic',
    };

    for (const [key, type] of Object.entries(visualTypeMap)) {
      if (stage.name.includes(key)) {
        return type;
      }
    }

    // Subject-specific defaults
    if (subject.toLowerCase().includes('history')) {
      return 'historical_imagery';
    }
    if (subject.toLowerCase().includes('math')) {
      return 'mathematical_animation';
    }
    if (subject.toLowerCase().includes('science')) {
      return 'scientific_visualization';
    }

    return 'educational_animation';
  }

  async combineMultiModalContent(scenes: Scene[]): Promise<any> {
    // Prepare content for video generation
    return {
      scenes: scenes.map(scene => ({
        id: scene.id,
        duration: scene.duration,
        visual: {
          prompt: this.visualizationEngine.translateToVideoPrompt(scene.visualSpec),
          style: scene.visualSpec.visualType,
          elements: scene.content.visualElements,
        },
        audio: {
          narration: scene.narration.text,
          pace: scene.narration.pace,
          pausePoints: scene.narration.pausePoints,
        },
        overlay: {
          title: scene.content.title,
          keyPoints: scene.content.keyPoints,
        },
        transition: scene.transitions,
      })),
      metadata: {
        totalDuration: scenes.reduce((sum, s) => sum + s.duration, 0),
        sceneCount: scenes.length,
      },
    };
  }
}
