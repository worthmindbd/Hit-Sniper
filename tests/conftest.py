import socket
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import serve  # noqa: E402


@pytest.fixture(scope="session")
def site(tmp_path_factory):
    """Serves the fake lead sites on 127.0.0.1-5; yields (port, submissions log path)."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    log = tmp_path_factory.mktemp("site") / "submissions.log"
    server = serve.start(port, log)
    yield port, log
    server.shutdown()


@pytest.fixture
def db(tmp_path):
    from hitsniper.db import DB
    return DB(tmp_path / "test.db")
