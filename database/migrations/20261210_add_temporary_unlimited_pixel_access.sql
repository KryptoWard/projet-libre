USE fight_and_draw;

ALTER TABLE user_progression
    ADD COLUMN unlimited_pixels_until DATETIME NULL AFTER pixel_stock;
