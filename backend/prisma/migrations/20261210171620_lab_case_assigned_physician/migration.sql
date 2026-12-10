-- AlterTable
ALTER TABLE "lab_cases" ADD COLUMN     "assigned_physician_id" TEXT;

-- CreateIndex
CREATE INDEX "lab_cases_assigned_physician_id_idx" ON "lab_cases"("assigned_physician_id");

-- AddForeignKey
ALTER TABLE "lab_cases" ADD CONSTRAINT "lab_cases_assigned_physician_id_fkey" FOREIGN KEY ("assigned_physician_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Mevcut vakaların doldurulması:
-- 1) Karar verilmiş vakalar kararı veren hekime atanır.
UPDATE "lab_cases" lc
SET "assigned_physician_id" = pd."physician_id"
FROM "physician_decisions" pd
WHERE pd."case_id" = lc."id" AND lc."assigned_physician_id" IS NULL;

-- 2) Kalan vakalar aktif hekimlere sırayla dağıtılır (hekim yoksa NULL kalır;
--    yönetici panelinden atanabilir).
WITH physicians AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at", "id") - 1 AS idx,
         COUNT(*) OVER () AS total
  FROM "users"
  WHERE "role" = 'PHYSICIAN' AND "is_active" = true
),
pending AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at", "id") - 1 AS idx
  FROM "lab_cases"
  WHERE "assigned_physician_id" IS NULL
)
UPDATE "lab_cases" lc
SET "assigned_physician_id" = p."id"
FROM pending pe
JOIN physicians p ON p.idx = pe.idx % p.total
WHERE lc."id" = pe."id";
