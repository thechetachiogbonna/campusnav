ALTER TABLE buildings
  DROP CONSTRAINT IF EXISTS buildings_check,
  ADD COLUMN IF NOT EXISTS source_survey_point_id UUID UNIQUE;

INSERT INTO buildings (
  name, slug, description, category_id, location, status,
  verification_status, published_at, source_survey_point_id
)
SELECT
  COALESCE(NULLIF(BTRIM(s.title), ''), NULLIF(BTRIM(s.comment), ''), 'Survey point ' || COALESCE(s.point_number, s.source_feature_index + 1)::text),
  'survey-' || s.id::text,
  CASE WHEN NULLIF(BTRIM(s.comment), '') IS DISTINCT FROM COALESCE(NULLIF(BTRIM(s.title), ''), NULLIF(BTRIM(s.comment), ''), 'Survey point ' || COALESCE(s.point_number, s.source_feature_index + 1)::text)
    THEN NULLIF(BTRIM(s.comment), '') ELSE NULL END,
  CASE
    WHEN lower(COALESCE(s.title, '') || ' ' || COALESCE(s.comment, '')) ~ '\m(faculty|faculties|department|school)\M' THEN 'faculties'
    WHEN lower(COALESCE(s.title, '') || ' ' || COALESCE(s.comment, '')) ~ '\m(library|book ?shop)\M' THEN 'libraries'
    WHEN lower(COALESCE(s.title, '') || ' ' || COALESCE(s.comment, '')) ~ '\m(ict|computer|lab|innovation)\M' THEN 'ict'
    WHEN lower(COALESCE(s.title, '') || ' ' || COALESCE(s.comment, '')) ~ '\m(cafeteria|canteen|food|cafe|restaurant)\M' THEN 'food'
    ELSE 'other'
  END,
  s.location, 'published', 'unverified', NOW(), s.id
FROM survey_points s
WHERE s.review_status <> 'rejected'
ON CONFLICT (source_survey_point_id) DO NOTHING;
