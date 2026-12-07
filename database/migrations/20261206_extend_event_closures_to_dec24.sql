-- Prolonge les fresques evenementielles jusqu'au 24 decembre 2026.
-- Les heures de fermeture existantes sont conservees en heure de New York,
-- soit 23:00 UTC pour la Clairiere et 20:00 UTC pour la Traversee en decembre.
START TRANSACTION;

UPDATE murals
SET closes_at_utc = CASE slug
    WHEN 'forest' THEN '2026-12-24 23:00:00'
    WHEN 'traversee-aventureuse' THEN '2026-12-24 20:00:00'
END
WHERE slug IN ('forest', 'traversee-aventureuse')
  AND (
      closes_at_utc IS NULL
      OR closes_at_utc < CASE slug
          WHEN 'forest' THEN '2026-12-24 23:00:00'
          WHEN 'traversee-aventureuse' THEN '2026-12-24 20:00:00'
      END
  );

SELECT slug, opens_at_utc, closes_at_utc
FROM murals
WHERE slug IN ('forest', 'traversee-aventureuse')
ORDER BY slug;

COMMIT;
