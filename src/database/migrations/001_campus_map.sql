CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE categories (
    id TEXT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    icon VARCHAR(100),
    color VARCHAR(30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO categories (id, name, icon, color) VALUES
    ('faculties', 'Faculties', 'school', '#003629'),
    ('libraries', 'Libraries', 'library', '#1769e0'),
    ('ict', 'ICT and Labs', 'devices', '#316bf3'),
    ('food', 'Food and Cafeterias', 'cafe', '#e87924'),
    ('administration', 'Administration', 'business', '#6650a4'),
    ('accommodation', 'Accommodation', 'home', '#008577'),
    ('other', 'Other', 'place', '#64716d')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE buildings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    slug VARCHAR(220) NOT NULL UNIQUE,
    description TEXT,
    category_id TEXT NOT NULL REFERENCES categories(id),
    location GEOMETRY(POINT, 4326) NOT NULL,
    footprint GEOMETRY(POLYGON, 4326),
    floors INTEGER CHECK (floors IS NULL OR floors > 0),
    is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'pending', 'published', 'archived')),
    verification_status VARCHAR(30) NOT NULL DEFAULT 'unverified'
        CHECK (verification_status IN ('unverified', 'verified', 'rejected')),
    created_by VARCHAR(100) NOT NULL DEFAULT 'campusmapper-admin',
    verified_by VARCHAR(100),
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (status <> 'published' OR verification_status = 'verified')
);

CREATE INDEX buildings_location_gix ON buildings USING GIST (location);
CREATE INDEX buildings_footprint_gix ON buildings USING GIST (footprint);
CREATE INDEX buildings_status_category_idx ON buildings (status, category_id);

CREATE TABLE entrances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    location GEOMETRY(POINT, 4326) NOT NULL,
    is_main BOOLEAN NOT NULL DEFAULT FALSE,
    is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX entrances_location_gix ON entrances USING GIST (location);
CREATE INDEX entrances_building_idx ON entrances (building_id);

CREATE TABLE pathway_nodes (
    id BIGSERIAL PRIMARY KEY,
    location GEOMETRY(POINT, 4326) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX pathway_nodes_location_gix ON pathway_nodes USING GIST (location);

CREATE TABLE pathways (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200),
    start_node_id BIGINT REFERENCES pathway_nodes(id),
    end_node_id BIGINT REFERENCES pathway_nodes(id),
    geometry GEOMETRY(LINESTRING, 4326) NOT NULL,
    surface VARCHAR(50),
    is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (start_node_id IS NULL OR end_node_id IS NULL OR start_node_id <> end_node_id)
);

CREATE INDEX pathways_geometry_gix ON pathways USING GIST (geometry);
CREATE INDEX pathways_status_idx ON pathways (status);
