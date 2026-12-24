"""Runs the service: python -m voiceflow_api"""

import uvicorn

from .config import get_settings

if __name__ == "__main__":
    s = get_settings()
    uvicorn.run("voiceflow_api.main:create_app", factory=True, host=s.host, port=s.port, access_log=False, server_header=False)
