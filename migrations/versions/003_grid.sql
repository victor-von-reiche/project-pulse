ALTER TABLE projects
    ADD COLUMN grid_budget bigint CHECK(grid_budget > 0),
    ADD COLUMN megawatts real CHECK(megawatts > 0),
    ADD COLUMN latitude real,
    ADD COLUMN longitude real,
    ADD COLUMN operator text,
    ADD COLUMN baseline text CHECK(baseline IN
        ('pending','accepted','conditional','rejected','over_budget')),
    ADD COLUMN response_days int,
    ADD COLUMN baseline_cost bigint;
CREATE INDEX ON audit ((evidence->>'message'));
