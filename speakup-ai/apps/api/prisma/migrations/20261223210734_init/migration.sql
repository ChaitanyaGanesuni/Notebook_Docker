-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "SessionMode" AS ENUM ('CONVERSATION', 'WORKPLACE', 'INTERVIEW', 'THINK', 'SPEECH');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('ACTIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "LessonStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "VocabularyStatus" AS ENUM ('NEW', 'LEARNING', 'KNOWN');

-- CreateEnum
CREATE TYPE "ProviderKind" AS ENUM ('LLM', 'STT', 'TTS', 'PRONUNCIATION');

-- CreateEnum
CREATE TYPE "TimingSource" AS ENUM ('AUDIO', 'TRANSCRIPT', 'NONE');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "passwordHash" TEXT,
    "isPersonal" BOOLEAN NOT NULL DEFAULT false,
    "displayName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "occupation" TEXT NOT NULL DEFAULT 'Software engineer',
    "techStack" TEXT[] DEFAULT ARRAY['Java', 'Spring Boot', 'Kafka', 'Redis', 'Salesforce', 'Agentforce', 'Microservices']::TEXT[],
    "goals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "challenges" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "difficulty" "Difficulty" NOT NULL DEFAULT 'INTERMEDIATE',
    "autoDifficulty" BOOLEAN NOT NULL DEFAULT true,
    "dailyMinutes" INTEGER NOT NULL DEFAULT 20,
    "responseLevel" INTEGER NOT NULL DEFAULT 0,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "consentAt" TIMESTAMP(3),
    "storeAudio" BOOLEAN NOT NULL DEFAULT false,
    "audioRetentionDays" INTEGER NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIProviderConfiguration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "ProviderKind" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIProviderConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "PlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "currentDay" INTEGER NOT NULL DEFAULT 1,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyLesson" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,
    "status" "LessonStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "content" JSONB NOT NULL,
    "score" INTEGER,
    "improvementTarget" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyLesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeakingSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientId" TEXT,
    "mode" "SessionMode" NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT,
    "difficulty" "Difficulty" NOT NULL,
    "targetSeconds" INTEGER,
    "responseLevel" INTEGER,
    "activity" TEXT,
    "status" "SessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "lessonId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "speakingMs" INTEGER NOT NULL DEFAULT 0,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpeakingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConversationMessage" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "role" "MessageRole" NOT NULL,
    "text" TEXT NOT NULL,
    "clientId" TEXT,
    "source" TEXT NOT NULL,
    "words" JSONB,
    "confidence" DOUBLE PRECISION,
    "audioFile" TEXT,
    "audioMime" TEXT,
    "audioExpires" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConversationMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeechMetrics" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "timingSource" "TimingSource" NOT NULL,
    "wordCount" INTEGER NOT NULL,
    "speakingMs" INTEGER NOT NULL,
    "wordsPerMinute" INTEGER,
    "responseMs" INTEGER,
    "longPauseCount" INTEGER NOT NULL,
    "fillerCount" INTEGER NOT NULL,
    "repeatCount" INTEGER NOT NULL,
    "averageSentenceLen" DOUBLE PRECISION NOT NULL,
    "continuity" DOUBLE PRECISION,
    "vocabularyDiversity" DOUBLE PRECISION,
    "detail" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpeechMetrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionEvaluation" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "overall" INTEGER,
    "fluency" INTEGER,
    "clarity" INTEGER,
    "pronunciation" INTEGER,
    "grammar" INTEGER,
    "vocabulary" INTEGER,
    "confidence" INTEGER,
    "responseSpeed" INTEGER,
    "sentenceConstruction" INTEGER,
    "feedback" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExerciseAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "lessonId" TEXT,
    "activity" TEXT,
    "exerciseKey" TEXT NOT NULL,
    "responseLevel" INTEGER,
    "responseLimit" INTEGER,
    "responseMs" INTEGER,
    "withinLimit" BOOLEAN,
    "speakingMs" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExerciseAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PronunciationAssessment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "lessonId" TEXT,
    "setKey" TEXT,
    "targetText" TEXT NOT NULL,
    "heardText" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "validated" BOOLEAN NOT NULL,
    "accuracy" INTEGER,
    "fluency" INTEGER,
    "completeness" INTEGER,
    "recognised" INTEGER NOT NULL,
    "words" JSONB NOT NULL,
    "intonation" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PronunciationAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VocabularyItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "term" TEXT NOT NULL,
    "meaning" TEXT NOT NULL,
    "example" TEXT NOT NULL,
    "status" "VocabularyStatus" NOT NULL DEFAULT 'NEW',
    "timesUsed" INTEGER NOT NULL DEFAULT 0,
    "lastPractisedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VocabularyItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "sessions" INTEGER NOT NULL DEFAULT 0,
    "speakingMs" INTEGER NOT NULL DEFAULT 0,
    "words" INTEGER NOT NULL DEFAULT 0,
    "wordsPerMinute" INTEGER,
    "responseMs" INTEGER,
    "longPausesPerMinute" DOUBLE PRECISION,
    "fluency" INTEGER,
    "overall" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyStreak" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "current" INTEGER NOT NULL DEFAULT 0,
    "longest" INTEGER NOT NULL DEFAULT 0,
    "lastActiveDate" DATE,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyStreak_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "UserProfile_userId_key" ON "UserProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AIProviderConfiguration_userId_kind_key" ON "AIProviderConfiguration"("userId", "kind");

-- CreateIndex
CREATE INDEX "TrainingPlan_userId_status_idx" ON "TrainingPlan"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DailyLesson_planId_dayNumber_key" ON "DailyLesson"("planId", "dayNumber");

-- CreateIndex
CREATE INDEX "SpeakingSession_userId_startedAt_idx" ON "SpeakingSession"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "SpeakingSession_userId_status_endedAt_idx" ON "SpeakingSession"("userId", "status", "endedAt");

-- CreateIndex
CREATE INDEX "SpeakingSession_lessonId_idx" ON "SpeakingSession"("lessonId");

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingSession_userId_clientId_key" ON "SpeakingSession"("userId", "clientId");

-- CreateIndex
CREATE INDEX "ConversationMessage_audioExpires_idx" ON "ConversationMessage"("audioExpires");

-- CreateIndex
CREATE UNIQUE INDEX "ConversationMessage_sessionId_seq_key" ON "ConversationMessage"("sessionId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "ConversationMessage_sessionId_clientId_key" ON "ConversationMessage"("sessionId", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "SpeechMetrics_messageId_key" ON "SpeechMetrics"("messageId");

-- CreateIndex
CREATE INDEX "SpeechMetrics_userId_createdAt_idx" ON "SpeechMetrics"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SpeechMetrics_sessionId_idx" ON "SpeechMetrics"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionEvaluation_sessionId_key" ON "SessionEvaluation"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "ExerciseAttempt_sessionId_key" ON "ExerciseAttempt"("sessionId");

-- CreateIndex
CREATE INDEX "ExerciseAttempt_userId_createdAt_idx" ON "ExerciseAttempt"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ExerciseAttempt_lessonId_activity_idx" ON "ExerciseAttempt"("lessonId", "activity");

-- CreateIndex
CREATE INDEX "PronunciationAssessment_userId_createdAt_idx" ON "PronunciationAssessment"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PronunciationAssessment_sessionId_idx" ON "PronunciationAssessment"("sessionId");

-- CreateIndex
CREATE INDEX "PronunciationAssessment_lessonId_idx" ON "PronunciationAssessment"("lessonId");

-- CreateIndex
CREATE INDEX "VocabularyItem_userId_status_idx" ON "VocabularyItem"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "VocabularyItem_userId_term_key" ON "VocabularyItem"("userId", "term");

-- CreateIndex
CREATE UNIQUE INDEX "LearningProgress_userId_date_key" ON "LearningProgress"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyStreak_userId_key" ON "DailyStreak"("userId");

-- AddForeignKey
ALTER TABLE "UserProfile" ADD CONSTRAINT "UserProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIProviderConfiguration" ADD CONSTRAINT "AIProviderConfiguration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPlan" ADD CONSTRAINT "TrainingPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyLesson" ADD CONSTRAINT "DailyLesson_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TrainingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeakingSession" ADD CONSTRAINT "SpeakingSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeakingSession" ADD CONSTRAINT "SpeakingSession_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "DailyLesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversationMessage" ADD CONSTRAINT "ConversationMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SpeakingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeechMetrics" ADD CONSTRAINT "SpeechMetrics_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeechMetrics" ADD CONSTRAINT "SpeechMetrics_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SpeakingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeechMetrics" ADD CONSTRAINT "SpeechMetrics_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ConversationMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionEvaluation" ADD CONSTRAINT "SessionEvaluation_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SpeakingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseAttempt" ADD CONSTRAINT "ExerciseAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseAttempt" ADD CONSTRAINT "ExerciseAttempt_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SpeakingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseAttempt" ADD CONSTRAINT "ExerciseAttempt_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "DailyLesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PronunciationAssessment" ADD CONSTRAINT "PronunciationAssessment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PronunciationAssessment" ADD CONSTRAINT "PronunciationAssessment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SpeakingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VocabularyItem" ADD CONSTRAINT "VocabularyItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VocabularyItem" ADD CONSTRAINT "VocabularyItem_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "SpeakingSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningProgress" ADD CONSTRAINT "LearningProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyStreak" ADD CONSTRAINT "DailyStreak_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
