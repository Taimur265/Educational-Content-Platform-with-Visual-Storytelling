import OpenAI from 'openai';
import { prisma } from '../server';
import { logger } from '../utils/logger';

interface ValidationResult {
  isAccurate: boolean;
  confidence: number;
  issues: AccuracyIssue[];
  corrections: Correction[];
  sources: string[];
}

interface AccuracyIssue {
  type: 'factual_error' | 'oversimplification' | 'outdated_info' | 'misleading' | 'incomplete';
  severity: 'low' | 'medium' | 'high' | 'critical';
  content: string;
  explanation: string;
}

interface Correction {
  original: string;
  corrected: string;
  explanation: string;
  source?: string;
}

interface ContentToValidate {
  text: string;
  subject: string;
  gradeLevel: string;
  topic: string;
}

// Domain-specific validation rules
const DOMAIN_RULES: Record<string, any> = {
  physics: {
    checkUnits: true,
    checkConservationLaws: true,
    commonMistakes: [
      { pattern: /centrifugal force/i, correction: 'centripetal force (centrifugal is a fictitious force)' },
      { pattern: /weight.*mass.*same/i, correction: 'weight and mass are different: mass is intrinsic, weight depends on gravity' },
    ],
  },
  chemistry: {
    checkBalancedEquations: true,
    checkPeriodicTableAccuracy: true,
    commonMistakes: [
      { pattern: /atoms.*destroyed/i, correction: 'atoms are rearranged, not created or destroyed' },
      { pattern: /organic.*means.*natural/i, correction: 'organic chemistry refers to carbon compounds, not natural vs synthetic' },
    ],
  },
  biology: {
    checkTaxonomy: true,
    checkEvolutionaryAccuracy: true,
    commonMistakes: [
      { pattern: /survival of the fittest/i, correction: 'natural selection favors traits suited to environment, not "strongest"' },
      { pattern: /humans evolved from chimps/i, correction: 'humans and chimps share a common ancestor' },
    ],
  },
  mathematics: {
    checkComputations: true,
    checkTheorems: true,
    commonMistakes: [
      { pattern: /divide by zero.*equals/i, correction: 'division by zero is undefined' },
      { pattern: /infinity.*number/i, correction: 'infinity is a concept, not a number' },
    ],
  },
  history: {
    checkDates: true,
    checkAttributions: true,
    checkBias: true,
  },
};

export class ScientificAccuracyValidator {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async validateContent(content: ContentToValidate): Promise<ValidationResult> {
    logger.info('Validating content for scientific accuracy', {
      subject: content.subject,
      topic: content.topic,
    });

    const issues: AccuracyIssue[] = [];
    const corrections: Correction[] = [];

    // First pass: domain-specific rule checking
    const domainIssues = this.checkDomainRules(content);
    issues.push(...domainIssues);

    // Second pass: AI-powered comprehensive validation
    const aiValidation = await this.aiValidation(content);
    issues.push(...aiValidation.issues);
    corrections.push(...aiValidation.corrections);

    // Third pass: grade-level appropriateness
    const appropriatenessIssues = await this.checkGradeLevelAppropriateness(content);
    issues.push(...appropriatenessIssues);

    // Calculate overall accuracy
    const isAccurate = issues.filter(i => i.severity === 'critical' || i.severity === 'high').length === 0;
    const confidence = this.calculateConfidence(issues);

    // Log validation record
    await this.logValidation(content, isAccurate, confidence, issues, corrections);

    return {
      isAccurate,
      confidence,
      issues,
      corrections,
      sources: aiValidation.sources,
    };
  }

  private checkDomainRules(content: ContentToValidate): AccuracyIssue[] {
    const issues: AccuracyIssue[] = [];
    const subject = content.subject.toLowerCase();

    // Find applicable rules
    let rules = DOMAIN_RULES[subject];

    // Also check for partial matches
    if (!rules) {
      for (const [domain, domainRules] of Object.entries(DOMAIN_RULES)) {
        if (subject.includes(domain) || domain.includes(subject)) {
          rules = domainRules;
          break;
        }
      }
    }

    if (!rules) return issues;

    // Check common mistakes
    if (rules.commonMistakes) {
      for (const mistake of rules.commonMistakes) {
        if (mistake.pattern.test(content.text)) {
          issues.push({
            type: 'factual_error',
            severity: 'medium',
            content: content.text.match(mistake.pattern)?.[0] || '',
            explanation: mistake.correction,
          });
        }
      }
    }

    return issues;
  }

  private async aiValidation(content: ContentToValidate): Promise<{
    issues: AccuracyIssue[];
    corrections: Correction[];
    sources: string[];
  }> {
    const prompt = `
You are a scientific accuracy validator for educational content. Carefully analyze this content for accuracy.

Subject: ${content.subject}
Grade Level: ${content.gradeLevel}
Topic: ${content.topic}

Content to validate:
"${content.text}"

Check for:
1. Factual errors
2. Oversimplifications that create misconceptions
3. Outdated information
4. Misleading statements
5. Important missing context

For each issue found, provide:
- type: factual_error, oversimplification, outdated_info, misleading, or incomplete
- severity: low, medium, high, or critical
- content: the problematic text
- explanation: why it's problematic

Also provide corrections with:
- original: the incorrect text
- corrected: the accurate version
- explanation: why this is more accurate
- source: authoritative source reference

Return JSON format:
{
  "issues": [...],
  "corrections": [...],
  "sources": ["list of authoritative sources consulted"],
  "overallAssessment": "brief summary"
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are a scientific accuracy expert with deep knowledge across disciplines. Be thorough but avoid being overly pedantic about appropriate simplifications for the grade level.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      return {
        issues: result.issues || [],
        corrections: result.corrections || [],
        sources: result.sources || [],
      };
    } catch (error) {
      logger.error('Error in AI validation', { error });
      return {
        issues: [],
        corrections: [],
        sources: [],
      };
    }
  }

  private async checkGradeLevelAppropriateness(content: ContentToValidate): Promise<AccuracyIssue[]> {
    const prompt = `
Check if this educational content is appropriately simplified for the grade level without creating misconceptions.

Grade Level: ${content.gradeLevel}
Subject: ${content.subject}
Topic: ${content.topic}

Content:
"${content.text}"

Identify any simplifications that:
1. Create misconceptions that will need to be "unlearned" later
2. Are overly complex for the grade level
3. Skip crucial foundational concepts

Return JSON: {"issues": [{"type": "oversimplification", "severity": "...", "content": "...", "explanation": "..."}]}
Return empty issues array if content is appropriate.
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert in age-appropriate science education.',
          },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');
      return result.issues || [];
    } catch (error) {
      logger.error('Error checking grade appropriateness', { error });
      return [];
    }
  }

  private calculateConfidence(issues: AccuracyIssue[]): number {
    if (issues.length === 0) return 1.0;

    const severityWeights = {
      low: 0.05,
      medium: 0.15,
      high: 0.3,
      critical: 0.5,
    };

    let penalty = 0;
    for (const issue of issues) {
      penalty += severityWeights[issue.severity];
    }

    return Math.max(0, 1 - penalty);
  }

  private async logValidation(
    content: ContentToValidate,
    isAccurate: boolean,
    confidence: number,
    issues: AccuracyIssue[],
    corrections: Correction[]
  ): Promise<void> {
    try {
      await prisma.accuracyValidation.create({
        data: {
          contentType: 'video_script',
          contentSnippet: content.text.substring(0, 500),
          isAccurate,
          confidence,
          validationMethod: 'ai_plus_rules',
          sources: [],
          corrections: corrections.length > 0 ? corrections : undefined,
          needsReview: issues.some(i => i.severity === 'high' || i.severity === 'critical'),
        },
      });
    } catch (error) {
      logger.error('Error logging validation', { error });
    }
  }

  async validateScript(
    script: string[],
    subject: string,
    gradeLevel: string,
    topic: string
  ): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];

    for (const segment of script) {
      const result = await this.validateContent({
        text: segment,
        subject,
        gradeLevel,
        topic,
      });
      results.push(result);
    }

    return results;
  }

  async suggestAccurateAlternative(
    inaccurateContent: string,
    subject: string,
    gradeLevel: string
  ): Promise<string> {
    const prompt = `
Rewrite this educational content to be scientifically accurate while maintaining grade-level appropriateness.

Original (inaccurate): "${inaccurateContent}"
Subject: ${subject}
Grade Level: ${gradeLevel}

Provide an accurate version that:
1. Fixes any factual errors
2. Maintains appropriate simplification for the grade level
3. Doesn't introduce new misconceptions

Return only the corrected text.
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: 'You are an expert educator focused on accuracy.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.3,
      });

      return response.choices[0].message.content || inaccurateContent;
    } catch (error) {
      logger.error('Error suggesting alternative', { error });
      return inaccurateContent;
    }
  }
}
