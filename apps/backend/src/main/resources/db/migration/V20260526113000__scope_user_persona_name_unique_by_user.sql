DO $$
DECLARE
    constraint_record RECORD;
BEGIN
    FOR constraint_record IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = CURRENT_SCHEMA()
          AND t.relname = 'user_personas'
          AND c.contype = 'u'
          AND (
              SELECT ARRAY_AGG(a.attname::TEXT ORDER BY key.ordinality)
              FROM UNNEST(c.conkey) WITH ORDINALITY AS key(attnum, ordinality)
              JOIN pg_attribute a
                ON a.attrelid = t.oid
               AND a.attnum = key.attnum
          ) = ARRAY['name']
    LOOP
        EXECUTE FORMAT(
            'ALTER TABLE %I.%I DROP CONSTRAINT %I',
            CURRENT_SCHEMA(),
            'user_personas',
            constraint_record.conname
        );
    END LOOP;
END $$;

DO $$
DECLARE
    index_record RECORD;
BEGIN
    FOR index_record IN
        SELECT i.relname
        FROM pg_index ix
        JOIN pg_class t ON t.oid = ix.indrelid
        JOIN pg_class i ON i.oid = ix.indexrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = CURRENT_SCHEMA()
          AND t.relname = 'user_personas'
          AND ix.indisunique = TRUE
          AND NOT EXISTS (
              SELECT 1
              FROM pg_constraint c
              WHERE c.conindid = ix.indexrelid
          )
          AND (
              SELECT ARRAY_AGG(a.attname::TEXT ORDER BY key.ordinality)
              FROM UNNEST(ix.indkey) WITH ORDINALITY AS key(attnum, ordinality)
              JOIN pg_attribute a
                ON a.attrelid = t.oid
               AND a.attnum = key.attnum
          ) = ARRAY['name']
    LOOP
        EXECUTE FORMAT(
            'DROP INDEX %I.%I',
            CURRENT_SCHEMA(),
            index_record.relname
        );
    END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_user_personas_user_id_name
    ON user_personas (user_id, name);
