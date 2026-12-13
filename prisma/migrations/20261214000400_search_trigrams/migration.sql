-- Search compares the query with each word of the title by trigrams
-- (word_similarity), which tolerates typos also in long titles. The GIN
-- index serves both that and the ILIKE '%term%' matches.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "Product_title_trgm_idx" ON "Product" USING GIN ("title" gin_trgm_ops);
