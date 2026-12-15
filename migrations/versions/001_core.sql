CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE settings (
    id int PRIMARY KEY CHECK(id=1),
    mode text NOT NULL,
    today date NOT NULL DEFAULT current_date,
    interval_days int NOT NULL DEFAULT 14 CHECK(interval_days BETWEEN 1 AND 90),
    alert_days int NOT NULL DEFAULT 3 CHECK(alert_days BETWEEN 0 AND 30),
    max_reminders int NOT NULL DEFAULT 2 CHECK(max_reminders BETWEEN 1 AND 5),
    auto_follow boolean NOT NULL DEFAULT true,
    last_check timestamptz
);
CREATE TABLE projects (
    id serial PRIMARY KEY, name text UNIQUE NOT NULL, kind text NOT NULL,
    phase text NOT NULL, owner text NOT NULL, progress int NOT NULL CHECK(progress BETWEEN 0 AND 100)
);
CREATE TABLE contacts (
    id serial PRIMARY KEY, project_id int NOT NULL REFERENCES projects,
    name text NOT NULL, email text NOT NULL, company text NOT NULL, role text NOT NULL,
    UNIQUE(project_id,email)
);
CREATE TABLE documents (
    id serial PRIMARY KEY, project_id int NOT NULL REFERENCES projects,
    title text NOT NULL, body text NOT NULL, embedding vector(384) NOT NULL,
    model text NOT NULL, added date NOT NULL
);
CREATE TABLE messages (
    id serial PRIMARY KEY, project_id int REFERENCES projects, event_id text UNIQUE NOT NULL,
    sender text NOT NULL, subject text NOT NULL, body text NOT NULL,
    received date NOT NULL, analysis jsonb NOT NULL
);
CREATE TABLE tasks (
    id serial PRIMARY KEY, project_id int NOT NULL REFERENCES projects,
    message_id int UNIQUE REFERENCES messages, contact_id int REFERENCES contacts,
    title text NOT NULL, started date NOT NULL, due date NOT NULL,
    dependency int REFERENCES tasks, waiting boolean NOT NULL DEFAULT false,
    reminders int NOT NULL DEFAULT 0, last_contact date, escalated date, completed date,
    automatic boolean NOT NULL DEFAULT true
);
CREATE TABLE actions (
    id serial PRIMARY KEY, project_id int NOT NULL REFERENCES projects,
    task_id int NOT NULL REFERENCES tasks, kind text NOT NULL, recipient text NOT NULL,
    subject text NOT NULL, body text NOT NULL, created date NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK(status IN
    ('pending','deferred','rejected','queued','sending','sent','uncertain','cancelled')),
    wake date, decided date, sent date, version int NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX one_active_action ON actions(task_id)
    WHERE status IN ('pending','deferred','queued','sending','uncertain');
CREATE TABLE audit (
    id bigserial PRIMARY KEY, project_id int REFERENCES projects,
    day date NOT NULL, recorded timestamptz NOT NULL DEFAULT now(),
    agent text NOT NULL, title text NOT NULL, reason text NOT NULL,
    evidence jsonb NOT NULL DEFAULT '{}', simulated boolean NOT NULL
);
CREATE INDEX ON messages(project_id, received);
CREATE INDEX ON tasks(project_id, due) WHERE completed IS NULL;
CREATE INDEX ON documents(project_id, model);
CREATE INDEX ON audit(project_id,id);
CREATE INDEX ON actions(project_id,status);
