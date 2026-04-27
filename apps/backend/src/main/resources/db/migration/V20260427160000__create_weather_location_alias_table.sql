CREATE TABLE IF NOT EXISTS weather_location_aliases (
    id BIGSERIAL PRIMARY KEY,
    alias VARCHAR(200) NOT NULL,
    normalized_alias VARCHAR(200) NOT NULL,
    city_name VARCHAR(200) NOT NULL,
    country_name VARCHAR(200),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    timezone VARCHAR(120),
    source VARCHAR(30) NOT NULL DEFAULT 'user_selection',
    hit_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_weather_location_alias_unique
    ON weather_location_aliases (normalized_alias, latitude, longitude);

CREATE INDEX IF NOT EXISTS ix_weather_location_alias_prefix
    ON weather_location_aliases (normalized_alias);
