# Project Pulse conventions

- Write source identifiers, docstrings, test descriptions, documentation, commit messages, workflow labels and GitHub content in English.
- Keep the user interface, application messages, generated correspondence and fictional sample data in German. Use English domain keys and localize their display values.
- Follow PEP 8. Add concise English docstrings to modules, classes and functions. Keep implementation explanations in the documentation and omit explanatory code comments.
- Test against a dedicated PostgreSQL database ending in `_test`. Keep the demonstration offline and isolate it from live delivery.
- Run the Python checks, browser tests and production frontend build before delivery.
