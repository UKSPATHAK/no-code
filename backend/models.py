"""
ShareBox - Pydantic Data Models and Schemas
Data contracts for REST APIs and WebSocket real-time signaling
"""

import time
from datetime import datetime, timezone
from enum import Enum
from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field


class DeviceType(str, Enum):
    LAPTOP = "laptop"
    SMARTPHONE = "smartphone"
    DESKTOP = "desktop"
    TABLET = "tablet"
    OTHER = "other"


class DeviceStatus(str, Enum):
    ONLINE = "online"
    IDLE = "idle"
    OFFLINE = "offline"


class TransferStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    CONNECTING = "connecting"
    TRANSFERRING = "transferring"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


# ==========================================
# Device Models
# ==========================================

class Device(BaseModel):
    id: str
    name: str
    type: str = "laptop"
    ip: str
    port: int = 8000
    os: str = "Unknown"
    avatar: str = "💻"
    status: str = "online"
    signal: int = 95
    last_seen: float = Field(default_factory=time.time)
    connected_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "type": self.type,
            "ip": self.ip,
            "port": self.port,
            "os": self.os,
            "avatar": self.avatar,
            "status": self.status,
            "signal": self.signal,
            "last_seen": self.last_seen,
            "connected_at": self.connected_at
        }


class DeviceRegisterRequest(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = "laptop"
    os: Optional[str] = None
    avatar: Optional[str] = None
    custom_id: Optional[str] = None


class DeviceUpdateRequest(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = None
    avatar: Optional[str] = None
    status: Optional[str] = None


# ==========================================
# File & Transfer Models
# ==========================================

class FileMetadata(BaseModel):
    name: str
    size: int
    type: Optional[str] = "application/octet-stream"


class TransferRequestCreate(BaseModel):
    sender_id: str
    receiver_id: str
    files: List[FileMetadata]
    total_size: Optional[int] = None
    transfer_id: Optional[str] = None


class TransferActionRequest(BaseModel):
    device_id: Optional[str] = None
    reason: Optional[str] = None


class Transfer(BaseModel):
    id: str
    sender_id: str
    sender_name: str
    sender_ip: str
    sender_avatar: str = "💻"
    receiver_id: str
    receiver_name: str
    receiver_ip: str
    receiver_avatar: str = "📱"
    files: List[FileMetadata]
    total_size: int
    transferred_bytes: int = 0
    progress: int = 0
    speed_mbps: float = 0.0
    status: str = "pending"
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    completed_at: Optional[str] = None
    failure_reason: Optional[str] = None
    file_path: Optional[str] = None
    download_url: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "sender_id": self.sender_id,
            "sender_name": self.sender_name,
            "sender_ip": self.sender_ip,
            "sender_avatar": self.sender_avatar,
            "receiver_id": self.receiver_id,
            "receiver_name": self.receiver_name,
            "receiver_ip": self.receiver_ip,
            "receiver_avatar": self.receiver_avatar,
            "files": [f.model_dump() for f in self.files],
            "total_size": self.total_size,
            "transferred_bytes": self.transferred_bytes,
            "progress": self.progress,
            "speed_mbps": self.speed_mbps,
            "status": self.status,
            "created_at": self.created_at,
            "completed_at": self.completed_at,
            "failure_reason": self.failure_reason,
            "download_url": self.download_url
        }


# ==========================================
# Network & WebSocket Messages
# ==========================================

class NetworkInfoResponse(BaseModel):
    hostname: str
    local_ip: str
    port: int
    local_url: str
    network_url: str
    network_available: bool
    internet_required: bool
    protocol: str = "http"


class WSMessage(BaseModel):
    type: str
    transfer_id: Optional[str] = None
    sender_id: Optional[str] = None
    receiver_id: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    timestamp: float = Field(default_factory=time.time)
