CREATE TABLE survey_imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_filename TEXT NOT NULL,
    source_sha256 CHAR(64) NOT NULL UNIQUE
        CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
    feature_count INTEGER NOT NULL CHECK (feature_count >= 0),
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE survey_points (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    survey_import_id UUID NOT NULL REFERENCES survey_imports(id) ON DELETE CASCADE,
    source_feature_index INTEGER NOT NULL CHECK (source_feature_index >= 0),
    point_number INTEGER CHECK (point_number IS NULL OR point_number > 0),
    title TEXT,
    comment TEXT,
    captured_at TIMESTAMPTZ,
    accuracy_m DOUBLE PRECISION CHECK (accuracy_m IS NULL OR accuracy_m >= 0),
    sample_count INTEGER CHECK (sample_count IS NULL OR sample_count >= 0),
    collector TEXT,
    device TEXT,
    elevation_m DOUBLE PRECISION,
    utm_zone TEXT,
    utm_easting DOUBLE PRECISION,
    utm_northing DOUBLE PRECISION,
    utm_epsg INTEGER,
    photo_paths TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    location GEOMETRY(POINT, 4326) NOT NULL,
    source_properties JSONB NOT NULL,
    review_status VARCHAR(20) NOT NULL DEFAULT 'unreviewed'
        CHECK (review_status IN ('unreviewed', 'accepted', 'rejected')),
    reviewed_by VARCHAR(100),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (survey_import_id, source_feature_index),
    CHECK (ST_X(location) BETWEEN -180 AND 180),
    CHECK (ST_Y(location) BETWEEN -90 AND 90)
);

CREATE INDEX survey_points_location_gix ON survey_points USING GIST (location);
CREATE INDEX survey_points_review_status_idx ON survey_points (review_status);
CREATE INDEX survey_points_import_idx ON survey_points (survey_import_id);
