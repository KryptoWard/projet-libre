USE fight_and_draw;

SET @main_mural_id := (
    SELECT id FROM murals WHERE slug = 'main' LIMIT 1
);

SET @needs_resize := (
    SELECT COUNT(*)
    FROM murals
    WHERE id = @main_mural_id AND width = 250 AND height = 120
);

UPDATE mural_pixels
SET x = x + 125, y = y + 60
WHERE mural_id = @main_mural_id AND @needs_resize = 1
ORDER BY x DESC, y DESC;

UPDATE moderation_pixel_snapshots
SET x = x + 125, y = y + 60
WHERE mural_id = @main_mural_id AND @needs_resize = 1
ORDER BY x DESC, y DESC;

UPDATE murals
SET width = 500, height = 240
WHERE id = @main_mural_id AND @needs_resize = 1;
