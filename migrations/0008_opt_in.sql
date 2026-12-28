-- 1: ticked the checkbox, 0: left it empty, NULL: the form had no checkbox.
ALTER TABLE emails ADD COLUMN opt_in INTEGER;
