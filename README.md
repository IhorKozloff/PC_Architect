# PC Architect

PC Architect is a full-stack web application designed to help users
build custom PCs, explore hardware components, check compatibility,
and manage their builds within a specified budget.

## Features

- Interactive PC builder with eight hardware categories.
- Hardware catalog featuring over 110 components with detailed
  technical specifications.
- Compatibility Engine with 20 automated hardware and validation checks.
- Real-time build cost calculation and budget validation.
- User authentication and personal accounts.
- Ability to save custom PC builds.
- Responsive user interface.

## Compatibility Engine

The application uses deterministic validation rules to analyze
hardware compatibility, including CPU sockets, memory types,
motherboard form factors, GPU dimensions, power supply requirements,
cooling systems, and storage interfaces.

Each check returns a clear status and explanation based on
available hardware specifications.

## AI Integration (In Development)

An AI-powered Build Analyzer is currently in development using
Google Gemini API.

The planned functionality includes personalized hardware recommendations,
structured build analysis, and explanations based on verified catalog
data and Compatibility Engine results.

The AI infrastructure includes structured responses, Zod validation,
error handling, request timeouts, and retry strategies with
exponential backoff.

## Tech Stack

### Frontend
- Next.js
- React
- TypeScript

### Backend & Database
- Next.js Server Actions
- REST API
- PostgreSQL
- Prisma ORM
- Auth.js
- Zod

### Artificial Intelligence
- Google Gemini API
- Structured Output
- Prompt Engineering
- Context Engineering (in development)

### Testing
- Jest
- Playwright
- ESLint

## Project Status

Actively developed and maintained. The core PC-building functionality
and Compatibility Engine are implemented, with AI-powered features
currently under development.

## Author

**Ihor Kozlov**