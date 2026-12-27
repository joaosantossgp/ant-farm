import os
from pathlib import Path


def shared() -> Path:
    """What the open windows and the agents' command share, outside every repository. The tests set another folder."""
    return Path(os.environ.get("ANT_FARM_SHARED") or Path.home() / ".ant-farm")
