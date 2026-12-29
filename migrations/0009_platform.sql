-- web, ios or android. NULL: a view from before this was kept, so on a website.
ALTER TABLE views ADD COLUMN platform TEXT;
