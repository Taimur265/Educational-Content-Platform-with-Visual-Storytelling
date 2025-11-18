import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting database seed...');

  // Create sample standards (Common Core Math example)
  const standards = await Promise.all([
    prisma.standard.create({
      data: {
        code: 'CCSS.MATH.CONTENT.6.RP.A.1',
        title: 'Understand ratio concepts',
        description: 'Understand the concept of a ratio and use ratio language to describe a ratio relationship between two quantities.',
        framework: 'COMMON_CORE',
        subject: 'Mathematics',
        gradeLevel: '6-8',
        domain: 'Ratios and Proportional Relationships',
      },
    }),
    prisma.standard.create({
      data: {
        code: 'NGSS.MS-PS1-1',
        title: 'Atomic and Molecular Models',
        description: 'Develop models to describe the atomic composition of simple molecules and extended structures.',
        framework: 'NGSS',
        subject: 'Science',
        gradeLevel: '6-8',
        domain: 'Physical Science',
      },
    }),
    prisma.standard.create({
      data: {
        code: 'NGSS.MS-LS1-6',
        title: 'Photosynthesis',
        description: 'Construct a scientific explanation based on evidence for the role of photosynthesis in the cycling of matter and flow of energy into and out of organisms.',
        framework: 'NGSS',
        subject: 'Science',
        gradeLevel: '6-8',
        domain: 'Life Science',
      },
    }),
    prisma.standard.create({
      data: {
        code: 'CCSS.ELA-LITERACY.RH.6-8.7',
        title: 'Visual and Multimedia Analysis',
        description: 'Integrate visual information with other information in print and digital texts.',
        framework: 'COMMON_CORE',
        subject: 'English',
        gradeLevel: '6-8',
        domain: 'Reading: History/Social Studies',
      },
    }),
  ]);

  console.log(`Created ${standards.length} standards`);

  // Create sample pedagogical patterns
  const patterns = await Promise.all([
    prisma.pedagogicalPattern.create({
      data: {
        name: 'Direct Instruction',
        description: 'Structured presentation of new content with clear examples and guided practice',
        category: 'CONCEPT_EXPLANATION',
        stages: [
          { name: 'Hook', duration: 15, description: 'Capture attention' },
          { name: 'Learning Objective', duration: 10, description: 'State goals' },
          { name: 'Concept Introduction', duration: 45, description: 'Present new content' },
          { name: 'Worked Example', duration: 40, description: 'Demonstrate application' },
          { name: 'Check for Understanding', duration: 20, description: 'Verify comprehension' },
          { name: 'Summary', duration: 15, description: 'Recap key points' },
        ],
        transitionGuidance: {
          general: 'Use clear verbal cues and visual transitions between stages',
        },
        bestPractices: [
          'Start with a compelling hook',
          'Use multiple representations',
          'Include pause points for processing',
        ],
        commonMistakes: [
          'Moving too quickly through content',
          'Not checking for understanding',
          'Overloading with information',
        ],
        researchCitations: ['Rosenshine, B. (2012). Principles of Instruction'],
        subjects: ['Mathematics', 'Science', 'History'],
        gradeLevels: ['3-5', '6-8', '9-12'],
      },
    }),
    prisma.pedagogicalPattern.create({
      data: {
        name: 'Inquiry-Based Learning',
        description: 'Student-driven discovery through investigation of phenomena',
        category: 'REAL_WORLD_APPLICATION',
        stages: [
          { name: 'Phenomenon', duration: 20, description: 'Present puzzling observation' },
          { name: 'Initial Ideas', duration: 15, description: 'Student hypotheses' },
          { name: 'Investigation', duration: 60, description: 'Explore evidence' },
          { name: 'Pattern Recognition', duration: 25, description: 'Identify patterns' },
          { name: 'Explanation', duration: 30, description: 'Build understanding' },
          { name: 'Reflection', duration: 15, description: 'Connect to question' },
        ],
        transitionGuidance: {
          general: 'Guide without giving answers; use questioning techniques',
        },
        bestPractices: [
          'Let students struggle productively',
          'Use authentic data when possible',
          'Connect to real-world applications',
        ],
        commonMistakes: [
          'Giving answers too quickly',
          'Not allowing enough exploration time',
        ],
        researchCitations: ['Bransford et al. (2000). How People Learn'],
        subjects: ['Science', 'Mathematics'],
        gradeLevels: ['6-8', '9-12', 'College'],
      },
    }),
  ]);

  console.log(`Created ${patterns.length} pedagogical patterns`);

  // Create sample templates
  const templates = await Promise.all([
    prisma.template.create({
      data: {
        name: 'Photosynthesis - Middle School',
        description: 'Complete lesson on photosynthesis covering light reactions, Calvin cycle, inputs/outputs, and real-world importance',
        category: 'quick-start',
        subject: 'Science',
        gradeLevel: '6-8',
        structure: {
          sections: [
            { type: 'hook', duration: 20, description: 'Why are plants green?' },
            { type: 'objective', duration: 10, description: 'State learning goals' },
            { type: 'concept', duration: 60, description: 'Light-dependent reactions' },
            { type: 'concept', duration: 60, description: 'Calvin cycle' },
            { type: 'summary', duration: 30, description: 'Inputs, outputs, importance' },
          ],
        },
        visualPresets: {
          style: 'educational',
          colorScheme: 'nature',
          animationType: 'diagram',
        },
        narrationPresets: {
          pace: 'moderate',
          tone: 'enthusiastic',
          includesPauses: true,
        },
        isPublic: true,
        usageCount: 0,
      },
    }),
    prisma.template.create({
      data: {
        name: 'Quadratic Equations - High School',
        description: 'Step-by-step guide to solving quadratic equations using multiple methods',
        category: 'quick-start',
        subject: 'Mathematics',
        gradeLevel: '9-12',
        structure: {
          sections: [
            { type: 'hook', duration: 15, description: 'Real-world quadratic problem' },
            { type: 'objective', duration: 10, description: 'Methods to learn' },
            { type: 'worked_example', duration: 45, description: 'Factoring method' },
            { type: 'worked_example', duration: 45, description: 'Quadratic formula' },
            { type: 'practice', duration: 30, description: 'Try it yourself' },
            { type: 'summary', duration: 15, description: 'When to use each method' },
          ],
        },
        visualPresets: {
          style: 'whiteboard',
          colorScheme: 'clean',
          animationType: 'step-by-step',
        },
        narrationPresets: {
          pace: 'slow',
          tone: 'professional',
          includesPauses: true,
        },
        isPublic: true,
        usageCount: 0,
      },
    }),
    prisma.template.create({
      data: {
        name: 'American Revolution - Middle School',
        description: 'Narrative-driven exploration of causes and key events of the American Revolution',
        category: 'quick-start',
        subject: 'History',
        gradeLevel: '6-8',
        structure: {
          sections: [
            { type: 'setting', duration: 20, description: 'Colonial America context' },
            { type: 'conflict', duration: 40, description: 'Growing tensions' },
            { type: 'key_events', duration: 60, description: 'Major battles and turning points' },
            { type: 'resolution', duration: 30, description: 'Declaration and aftermath' },
            { type: 'significance', duration: 20, description: 'Impact on today' },
          ],
        },
        visualPresets: {
          style: 'historical',
          colorScheme: 'vintage',
          animationType: 'timeline',
        },
        narrationPresets: {
          pace: 'moderate',
          tone: 'storytelling',
          includesPauses: true,
        },
        isPublic: true,
        usageCount: 0,
      },
    }),
  ]);

  console.log(`Created ${templates.length} templates`);

  // Create sample concept visualizations
  const visualizations = await Promise.all([
    prisma.conceptVisualization.create({
      data: {
        concept: 'Photosynthesis',
        subject: 'Science',
        visualType: 'animation',
        visualDescription: 'Animated diagram showing inputs (CO2, H2O, light) flowing into chloroplast and outputs (glucose, O2) emerging',
        keyElements: [
          { name: 'Chloroplast', type: 'object', description: 'Green organelle, cross-section view' },
          { name: 'Light arrows', type: 'animation', description: 'Yellow arrows entering from sun' },
          { name: 'CO2 molecules', type: 'animation', description: 'Red molecules entering stomata' },
          { name: 'H2O molecules', type: 'animation', description: 'Blue molecules from roots' },
          { name: 'Glucose', type: 'animation', description: 'Green hexagon output' },
          { name: 'O2 bubbles', type: 'animation', description: 'Clear bubbles releasing' },
        ],
        beginnerVersion: {
          description: 'Simple factory metaphor: sunlight + water + air = food + oxygen',
          keyElements: ['Sun', 'Factory (plant)', 'Food output'],
        },
        intermediateVersion: {
          description: 'Chemical equation with visual representations of each component',
          keyElements: ['Chloroplast', 'All inputs/outputs with labels'],
        },
        advancedVersion: {
          description: 'Light and dark reactions with electron transport chain',
          keyElements: ['Thylakoid', 'Stroma', 'ATP synthase', 'NADPH'],
        },
        commonMisconceptions: [
          'Plants only do photosynthesis (they also respire)',
          'Photosynthesis only happens during the day',
          'Plants get food from soil',
        ],
        relatedConcepts: ['Cellular respiration', 'Carbon cycle', 'Food chains'],
      },
    }),
  ]);

  console.log(`Created ${visualizations.length} concept visualizations`);

  // Create demo user
  const passwordHash = await bcrypt.hash('demo123456', 12);
  const demoUser = await prisma.user.create({
    data: {
      email: 'demo@eduplatform.com',
      passwordHash,
      firstName: 'Demo',
      lastName: 'Teacher',
      role: 'TEACHER',
      subscriptionTier: 'PROFESSIONAL',
      gradeLevel: ['6-8', '9-12'],
      subjects: ['Science', 'Mathematics'],
    },
  });

  console.log(`Created demo user: ${demoUser.email}`);

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
