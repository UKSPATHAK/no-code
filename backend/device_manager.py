"""
ShareBox - Device Manager
In-memory, thread-safe device discovery and presence tracking for local campus networks.
"""

import time
import uuid
from threading import Lock
from typing import Dict, List, Optional
from models import Device, DeviceRegisterRequest, DeviceUpdateRequest


def get_default_avatar(device_type: str) -> str:
    type_map = {
        "laptop": "💻",
        "smartphone": "📱",
        "desktop": "🖥️",
        "tablet": "📟",
        "other": "📡"
    }
    return type_map.get(device_type.lower(), "💻")


class DeviceManager:
    """
    Manages active devices present on the local Wi-Fi / hotspot mesh.
    """
    def __init__(self):
        self._devices: Dict[str, Device] = {}
        self._lock = Lock()

    def register_device(
        self,
        request: DeviceRegisterRequest,
        client_ip: str,
        port: int = 8000
    ) -> Device:
        """
        Registers a new device or updates an existing connected peer.
        """
        with self._lock:
            # Check if custom ID was sent and exists
            device_id = request.custom_id
            if device_id and device_id in self._devices:
                dev = self._devices[device_id]
                if request.name:
                    dev.name = request.name
                if request.type:
                    dev.type = request.type
                if request.os:
                    dev.os = request.os
                if request.avatar:
                    dev.avatar = request.avatar
                dev.ip = client_ip
                dev.port = port
                dev.status = "online"
                dev.last_seen = time.time()
                return dev

            # Otherwise create a fresh unique device ID
            if not device_id:
                device_id = f"dev_{uuid.uuid4().hex[:8]}"

            dev_type = request.type or "laptop"
            name = request.name or f"Device-{device_id[-4:]}"
            avatar = request.avatar or get_default_avatar(dev_type)
            os_name = request.os or "Unknown OS"

            device = Device(
                id=device_id,
                name=name,
                type=dev_type,
                ip=client_ip,
                port=port,
                os=os_name,
                avatar=avatar,
                status="online",
                signal=95,
                last_seen=time.time()
            )

            self._devices[device_id] = device
            return device

    def update_heartbeat(self, device_id: str) -> bool:
        """
        Refreshes the heartbeat timestamp of a registered device.
        """
        with self._lock:
            if device_id in self._devices:
                self._devices[device_id].last_seen = time.time()
                self._devices[device_id].status = "online"
                return True
            return False

    def get_device(self, device_id: str) -> Optional[Device]:
        """
        Retrieves device details by device_id.
        """
        with self._lock:
            return self._devices.get(device_id)

    def get_all_devices(
        self,
        exclude_id: Optional[str] = None,
        active_only: bool = True
    ) -> List[Device]:
        """
        Returns a list of all currently known devices on the local network.
        """
        with self._lock:
            devices = list(self._devices.values())

        if active_only:
            devices = [d for d in devices if d.status == "online"]

        if exclude_id:
            devices = [d for d in devices if d.id != exclude_id]

        return devices

    def update_device(
        self,
        device_id: str,
        updates: DeviceUpdateRequest
    ) -> Optional[Device]:
        """
        Updates metadata such as friendly name or avatar.
        """
        with self._lock:
            if device_id not in self._devices:
                return None

            device = self._devices[device_id]
            if updates.name:
                device.name = updates.name
            if updates.type:
                device.type = updates.type
                if not updates.avatar:
                    device.avatar = get_default_avatar(updates.type)
            if updates.avatar:
                device.avatar = updates.avatar
            if updates.status:
                device.status = updates.status
            device.last_seen = time.time()
            return device

    def remove_device(self, device_id: str) -> Optional[Device]:
        """
        Explicitly removes a device upon disconnection.
        """
        with self._lock:
            return self._devices.pop(device_id, None)

    def cleanup_inactive_devices(self, timeout_seconds: int = 30) -> List[Device]:
        """
        Scans for devices that haven't sent a heartbeat within the timeout window.
        Removes them from the active list and returns them for broadcast.
        """
        now = time.time()
        expired: List[Device] = []

        with self._lock:
            expired_ids = [
                did for did, dev in self._devices.items()
                if now - dev.last_seen > timeout_seconds
            ]
            for did in expired_ids:
                dev = self._devices.pop(did)
                dev.status = "offline"
                expired.append(dev)

        return expired


# Global device manager instance
device_manager = DeviceManager()
