"""
ShareBox - Configuration Module
Campus-Local File Sharing Backend Configuration
"""

import os
from pathlib import Path

# Paths
BACKEND_DIR = Path(__file__).resolve().parent
BASE_DIR = BACKEND_DIR.parent
UPLOAD_DIR = BASE_DIR / "uploads"
FRONTEND_DIR = BASE_DIR / "frontend"
SHARED_DIR = BASE_DIR / "shared"

# Ensure runtime directories exist
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
FRONTEND_DIR.mkdir(parents=True, exist_ok=True)
SHARED_DIR.mkdir(parents=True, exist_ok=True)

# Server Network Settings
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8000"))

# Transfer & Security Settings
# Max allowed file size per upload: 2 GB default
MAX_UPLOAD_SIZE = int(os.getenv("MAX_UPLOAD_SIZE", str(2 * 1024 * 1024 * 1024)))
# Heartbeat expiration for connected devices (seconds)
HEARTBEAT_TIMEOUT = int(os.getenv("HEARTBEAT_TIMEOUT", "30"))
# Inactive cleanup loop interval (seconds)
CLEANUP_INTERVAL = int(os.getenv("CLEANUP_INTERVAL", "15"))
# Temporary upload retention duration before automatic cleanup (seconds, 1 hour default)
UPLOAD_RETENTION_SECONDS = int(os.getenv("UPLOAD_RETENTION_SECONDS", "3600"))

# Application Info
APP_NAME = "ShareBox"
APP_VERSION = "1.0.0"
APP_DESCRIPTION = "Campus-Local Peer-to-Peer File Sharing Network"
