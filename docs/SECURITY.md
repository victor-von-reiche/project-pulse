# Security boundary

The shipped application serves a fixed synthetic case. The Docker service runs as a non-root user on loopback with a read-only filesystem, dropped capabilities, host validation and a content security policy. The production image contains the grid entry point only. PostgreSQL is available separately for regression tests. No previous background scheduler, mail adapter, portfolio routes or credentials are loaded by the application.

All source bytes are public and processed in browser memory. The application has no file upload, account, persistent project store or submission endpoint. The HTML export and Pages site contain the same public fixtures. Do not insert real documents. The offline file runs without the Docker server's HTTP headers.

The decision and release controls enforce a sequence in the demo. Local timestamps and client-generated reports are editable. A real release requires authenticated roles, immutable server-side evidence, authorization checks on every write, independently verified source files and explicit review of current operator requirements. No client-side decision can authorize a transaction.
