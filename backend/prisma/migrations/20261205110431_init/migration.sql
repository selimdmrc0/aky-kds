-- CreateEnum
CREATE TYPE "Role" AS ENUM ('PHYSICIAN', 'ADMIN');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "ResultFlag" AS ENUM ('NORMAL', 'LOW', 'HIGH', 'CRITICAL_LOW', 'CRITICAL_HIGH');

-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('PENDING_PREDICTION', 'AWAITING_DECISION', 'DECIDED');

-- CreateEnum
CREATE TYPE "PredictionStatus" AS ENUM ('AUTO_SUGGESTION', 'MANUAL_REVIEW');

-- CreateEnum
CREATE TYPE "DecisionType" AS ENUM ('APPROVE', 'OVERRIDE', 'REJECT');

-- CreateEnum
CREATE TYPE "DecisionReason" AS ENUM ('CLINICAL_JUDGEMENT', 'PATIENT_HISTORY', 'DEPARTMENT_AVAILABILITY', 'SUSPECTED_MODEL_ERROR', 'INSUFFICIENT_DATA', 'OTHER');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('SMS_SIMULATED');

-- CreateEnum
CREATE TYPE "NotificationTemplate" AS ENUM ('REFERRAL', 'NORMAL_RESULT');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'PHYSICIAN',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "specialties" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name_tr" TEXT NOT NULL,
    "is_referral" BOOLEAN NOT NULL DEFAULT true,
    "is_critical" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "specialties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_tests" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name_tr" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "loinc_code" TEXT,
    "required_core" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "lab_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reference_ranges" (
    "id" SERIAL NOT NULL,
    "lab_test_id" INTEGER NOT NULL,
    "sex" "Sex",
    "age_min" INTEGER,
    "age_max" INTEGER,
    "low" DOUBLE PRECISION,
    "high" DOUBLE PRECISION,
    "critical_low" DOUBLE PRECISION,
    "critical_high" DOUBLE PRECISION,

    CONSTRAINT "reference_ranges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" TEXT NOT NULL,
    "protocol_no" TEXT NOT NULL,
    "birth_year" INTEGER NOT NULL,
    "sex" "Sex" NOT NULL,
    "phone_masked" TEXT,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_cases" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "collected_at" TIMESTAMP(3) NOT NULL,
    "age_at_case" INTEGER NOT NULL,
    "status" "CaseStatus" NOT NULL DEFAULT 'PENDING_PREDICTION',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_results" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "lab_test_id" INTEGER NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "flag" "ResultFlag" NOT NULL,

    CONSTRAINT "lab_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "predictions" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "status" "PredictionStatus" NOT NULL,
    "top_confidence" DOUBLE PRECISION NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "all_normal_by_rule" BOOLEAN NOT NULL,
    "critical_alerts" JSONB,
    "warnings" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "disclaimer" TEXT,
    "raw_response" JSONB NOT NULL,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "predictions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prediction_items" (
    "id" TEXT NOT NULL,
    "prediction_id" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "specialty_id" INTEGER NOT NULL,
    "probability" DOUBLE PRECISION NOT NULL,
    "lift" DOUBLE PRECISION,

    CONSTRAINT "prediction_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "explanations" (
    "id" TEXT NOT NULL,
    "prediction_id" TEXT NOT NULL,
    "feature_code" TEXT NOT NULL,
    "feature_value" DOUBLE PRECISION,
    "shap_value" DOUBLE PRECISION NOT NULL,
    "rank" INTEGER NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "explanations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physician_decisions" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "physician_id" TEXT NOT NULL,
    "type" "DecisionType" NOT NULL,
    "selected_specialty_id" INTEGER,
    "selected_rank" INTEGER,
    "reason" "DecisionReason",
    "note" TEXT,
    "time_to_decision_ms" INTEGER,
    "decided_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "physician_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "decision_id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'SMS_SIMULATED',
    "template" "NotificationTemplate" NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "payload" JSONB,
    "ip_address" TEXT,
    "prev_hash" TEXT,
    "hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "specialties_code_key" ON "specialties"("code");

-- CreateIndex
CREATE UNIQUE INDEX "lab_tests_code_key" ON "lab_tests"("code");

-- CreateIndex
CREATE INDEX "reference_ranges_lab_test_id_idx" ON "reference_ranges"("lab_test_id");

-- CreateIndex
CREATE UNIQUE INDEX "patients_protocol_no_key" ON "patients"("protocol_no");

-- CreateIndex
CREATE INDEX "lab_cases_patient_id_idx" ON "lab_cases"("patient_id");

-- CreateIndex
CREATE INDEX "lab_cases_status_idx" ON "lab_cases"("status");

-- CreateIndex
CREATE UNIQUE INDEX "lab_results_case_id_lab_test_id_key" ON "lab_results"("case_id", "lab_test_id");

-- CreateIndex
CREATE UNIQUE INDEX "predictions_case_id_key" ON "predictions"("case_id");

-- CreateIndex
CREATE UNIQUE INDEX "prediction_items_prediction_id_rank_key" ON "prediction_items"("prediction_id", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "explanations_prediction_id_rank_key" ON "explanations"("prediction_id", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "physician_decisions_case_id_key" ON "physician_decisions"("case_id");

-- CreateIndex
CREATE INDEX "physician_decisions_physician_id_idx" ON "physician_decisions"("physician_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_decision_id_key" ON "notifications"("decision_id");

-- CreateIndex
CREATE UNIQUE INDEX "audit_logs_hash_key" ON "audit_logs"("hash");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "reference_ranges" ADD CONSTRAINT "reference_ranges_lab_test_id_fkey" FOREIGN KEY ("lab_test_id") REFERENCES "lab_tests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_results" ADD CONSTRAINT "lab_results_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "lab_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_results" ADD CONSTRAINT "lab_results_lab_test_id_fkey" FOREIGN KEY ("lab_test_id") REFERENCES "lab_tests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "lab_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prediction_items" ADD CONSTRAINT "prediction_items_prediction_id_fkey" FOREIGN KEY ("prediction_id") REFERENCES "predictions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prediction_items" ADD CONSTRAINT "prediction_items_specialty_id_fkey" FOREIGN KEY ("specialty_id") REFERENCES "specialties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "explanations" ADD CONSTRAINT "explanations_prediction_id_fkey" FOREIGN KEY ("prediction_id") REFERENCES "predictions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physician_decisions" ADD CONSTRAINT "physician_decisions_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "lab_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physician_decisions" ADD CONSTRAINT "physician_decisions_physician_id_fkey" FOREIGN KEY ("physician_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physician_decisions" ADD CONSTRAINT "physician_decisions_selected_specialty_id_fkey" FOREIGN KEY ("selected_specialty_id") REFERENCES "specialties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "physician_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
