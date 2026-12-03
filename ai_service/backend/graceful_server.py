import logging
import os
import sys

# Allow running this file directly from ai_service/backend while keeping the
# `backend.*` absolute imports used by the rest of the service.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from uvicorn import Config
from uvicorn.server import Server

import backend.services.job_tracker as job_tracker


class GracefulServer(Server):
    async def shutdown(self, sockets=None):
        job_tracker.shutting_down = True
        await super().shutdown(sockets=sockets)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    config = Config(
        "backend.main:app",
        host="127.0.0.1",
        port=int(os.getenv("AI_SERVICE_PORT", "8000")),
        timeout_graceful_shutdown=30,
    )
    GracefulServer(config).run()
