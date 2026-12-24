-- Birim dönüşümü: girilen birimdeki değer saklanır (standart değer `value` alanında)
ALTER TABLE "lab_results" ADD COLUMN "original_value" DOUBLE PRECISION;
