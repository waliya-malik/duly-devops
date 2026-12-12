import os
import tempfile

# Tests use a throwaway SQLite file, so no PostgreSQL or Redis is needed.
os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")
