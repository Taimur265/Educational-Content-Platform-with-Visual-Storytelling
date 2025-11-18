# Educational Content Platform with Visual Storytelling

Transform educational materials into engaging videos that visualize complex concepts, demonstrate scientific principles, and bring historical events to life.

## Overview

This platform addresses the challenge educators face in creating compelling visual content. It converts lesson plans, textbook content, learning objectives, and curriculum standards into professionally produced educational videos that enhance learning outcomes.

## Features

### Core Engines
- **Curriculum Alignment Engine** - Aligns content with educational standards (Common Core, NGSS, state standards)
- **Pedagogical Pattern Library** - Structures content using research-backed teaching patterns
- **Scientific Accuracy Validator** - Validates content against authoritative sources
- **Concept Visualization Translator** - Converts abstract concepts into visual representations
- **Multi-Modal Content Orchestrator** - Combines visuals, narration, and text overlays
- **Adaptive Difficulty System** - Adjusts content complexity for grade level
- **Narration Generation Engine** - Creates pedagogically-optimized narration
- **Assessment Integration** - Generates aligned quizzes and tests

### User Features
- Quick-start templates for common topics
- Learning objective entry and parsing
- Visual style selection
- Preview and iteration
- LMS publishing (Canvas, Google Classroom, Moodle, Blackboard)
- Assessment export (Kahoot, Quizizz, QTI, CSV)

### Educational Effectiveness
- Strategic pause points for comprehension
- Visual scaffolding with progressive complexity
- Multiple representations of concepts
- Misconception addressing
- Retrieval practice integration
- Accessibility compliance (captions, transcripts)

## Tech Stack

### Backend
- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL with Prisma ORM
- **Authentication**: JWT
- **AI**: OpenAI GPT-4 for content generation

### Frontend
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **State**: Zustand + React Query
- **Forms**: React Hook Form

## Getting Started

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- OpenAI API key

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/Educational-Content-Platform-with-Visual-Storytelling.git
cd Educational-Content-Platform-with-Visual-Storytelling
```

2. Install dependencies:
```bash
npm install
cd client && npm install && cd ..
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Set up the database:
```bash
npx prisma generate
npx prisma db push
npm run db:seed
```

5. Start development servers:
```bash
npm run dev
```

The API will be available at `http://localhost:3001` and the frontend at `http://localhost:3000`.

### Demo Account
- Email: `demo@eduplatform.com`
- Password: `demo123456`

## Project Structure

```
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Page components
│   │   ├── services/       # API services
│   │   └── store/          # State management
│   └── ...
├── prisma/
│   ├── schema.prisma       # Database schema
│   └── seed.ts             # Seed data
├── src/
│   ├── engines/            # Core educational engines
│   │   ├── curriculumAlignment.engine.ts
│   │   ├── pedagogicalPatterns.engine.ts
│   │   ├── scientificAccuracy.engine.ts
│   │   ├── conceptVisualization.engine.ts
│   │   ├── contentOrchestrator.engine.ts
│   │   ├── adaptiveDifficulty.engine.ts
│   │   ├── narration.engine.ts
│   │   └── assessmentGenerator.engine.ts
│   ├── middleware/         # Express middleware
│   ├── routes/             # API routes
│   ├── services/           # Business logic services
│   └── utils/              # Utilities
└── ...
```

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `GET /api/v1/auth/me` - Get current user

### Videos
- `GET /api/v1/videos` - List videos
- `POST /api/v1/videos` - Create video
- `GET /api/v1/videos/:id` - Get video details
- `POST /api/v1/videos/:id/generate` - Generate video
- `POST /api/v1/videos/:id/preview` - Preview structure
- `POST /api/v1/videos/:id/publish` - Publish video

### Templates
- `GET /api/v1/templates/public` - Browse public templates
- `GET /api/v1/templates/quick-start/:topic` - Quick-start templates

### Assessments
- `GET /api/v1/assessments` - List assessments
- `POST /api/v1/assessments/generate` - Generate from video
- `POST /api/v1/assessments/:id/export` - Export assessment

### Standards
- `GET /api/v1/standards/search` - Search standards
- `GET /api/v1/standards/framework/:framework` - Get by framework

### LMS Integration
- `GET /api/v1/lms/connections` - List connections
- `POST /api/v1/lms/connect` - Connect LMS
- `POST /api/v1/lms/publish` - Publish to LMS

## Configuration

### Environment Variables

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret for JWT signing |
| `OPENAI_API_KEY` | OpenAI API key |
| `VIDEO_API_KEY` | Video generation service API key |
| `CANVAS_API_KEY` | Canvas LMS API key |
| `GOOGLE_CLASSROOM_CLIENT_ID` | Google OAuth client ID |

## Business Model

- **Free Tier**: 3 videos/month, 2-minute max
- **Basic**: $9.99/month - 20 videos, LMS integration
- **Professional**: $29.99/month - 100 videos, assessments, analytics
- **Institution**: Custom pricing - Unlimited, admin features
- **Enterprise**: Custom - API access, white-label

## Compliance

- FERPA compliant for student data privacy
- COPPA compliant for under-13 content
- WCAG 2.1 AA accessibility standards
- SOC 2 Type II security (planned)

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit changes: `git commit -m 'Add my feature'`
4. Push to branch: `git push origin feature/my-feature`
5. Open a Pull Request

## License

MIT License - see LICENSE file for details.

## Support

- Documentation: [docs.eduplatform.com](https://docs.eduplatform.com)
- Issues: [GitHub Issues](https://github.com/yourusername/Educational-Content-Platform/issues)
- Email: support@eduplatform.com

## Acknowledgments

- Built with research from learning science and educational psychology
- Pedagogical patterns based on Rosenshine's Principles of Instruction
- Cognitive load theory by Sweller
- Multimedia learning principles by Mayer
