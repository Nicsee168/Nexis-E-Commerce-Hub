CREATE TABLE IF NOT EXISTS daily_summary (
 slot TEXT NOT NULL, day TEXT NOT NULL, src TEXT NOT NULL, metrics TEXT NOT NULL,
 PRIMARY KEY (slot, day, src)
);
