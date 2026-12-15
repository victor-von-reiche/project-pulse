"""Install the schema and grant the runtime role its database privileges."""

import os

from psycopg import sql

from .db import DEMO, connect, migrate


def provision():
    """Configure a dedicated application login in the local container stack."""
    password = os.environ["PULSE_APP_PASSWORD"]
    if len(password) < 24 or password == os.environ["POSTGRES_PASSWORD"]:
        raise RuntimeError("Provide distinct random database credentials")
    with connect() as db:
        migrate(db)
        row = db.execute(
            "SELECT 1 FROM pg_roles WHERE rolname='pulse_app'"
        ).fetchone()
        if not row:
            db.execute("CREATE ROLE pulse_app LOGIN")
        digest = db.pgconn.encrypt_password(
            password.encode(), b"pulse_app", b"scram-sha-256"
        ).decode()
        db.execute(
            sql.SQL("ALTER ROLE pulse_app PASSWORD {}").format(
                sql.Literal(digest)
            )
        )
        db.execute("""GRANT USAGE ON SCHEMA public TO pulse_app;
            GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO pulse_app;
            GRANT SELECT ON settings TO pulse_app;
            GRANT UPDATE(interval_days,alert_days,max_reminders,
                auto_follow,last_check) ON settings TO pulse_app;
            GRANT SELECT,INSERT ON projects,contacts,documents,messages,
                tasks,actions,audit TO pulse_app;
            GRANT UPDATE ON tasks,actions TO pulse_app;
            GRANT UPDATE(project_id,analysis) ON messages TO pulse_app;
            GRANT UPDATE(kind,phase,owner,progress,grid_budget,
                megawatts,latitude,longitude,operator,baseline,
                response_days,baseline_cost) ON projects TO pulse_app
        """)
        if DEMO:
            db.execute("""GRANT UPDATE(today) ON settings TO pulse_app;
                GRANT TRUNCATE ON projects,contacts,documents,messages,
                tasks,actions,audit TO pulse_app""")


if __name__ == "__main__":
    provision()
