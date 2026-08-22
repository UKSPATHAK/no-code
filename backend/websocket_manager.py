"""
ShareBox - WebSocket Manager
Connection management, real-time event distribution, transfer coordination,
and WebRTC signaling relay for campus peers.
"""

import json
import asyncio
from typing import Dict, Set, Optional, Any, List
from fastapi import WebSocket


class WebSocketManager:
    """
    Coordinates persistent WebSocket connections across devices on the local network.
    """
    def __init__(self):
        # Maps device_id to a set of active WebSockets (supports multiple tabs from same device)
        self._device_sockets: Dict[str, Set[WebSocket]] = {}
        # Maps WebSocket instance to device_id
        self._socket_to_device: Dict[WebSocket, str] = {}
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, device_id: str) -> None:
        """
        Registers an accepted WebSocket connection for a given device.
        """
        async with self._lock:
            if device_id not in self._device_sockets:
                self._device_sockets[device_id] = set()
            self._device_sockets[device_id].add(websocket)
            self._socket_to_device[websocket] = device_id

    async def disconnect(self, websocket: WebSocket, device_id: Optional[str] = None) -> Optional[str]:
        """
        Unregisters a closing WebSocket connection.
        Returns the device_id if no remaining connections exist for that device.
        """
        async with self._lock:
            did = device_id or self._socket_to_device.get(websocket)
            if websocket in self._socket_to_device:
                del self._socket_to_device[websocket]

            if did and did in self._device_sockets:
                self._device_sockets[did].discard(websocket)
                if not self._device_sockets[did]:
                    del self._device_sockets[did]
                    return did
            return None

    def is_device_online(self, device_id: str) -> bool:
        """Checks if a device has an active WebSocket session."""
        return device_id in self._device_sockets and len(self._device_sockets[device_id]) > 0

    async def send_to_device(self, device_id: str, message: Dict[str, Any]) -> bool:
        """
        Sends a JSON message directly to all active WebSocket connections of a specific device.
        """
        sockets_to_send: List[WebSocket] = []
        async with self._lock:
            if device_id in self._device_sockets:
                sockets_to_send = list(self._device_sockets[device_id])

        if not sockets_to_send:
            return False

        payload = json.dumps(message) if isinstance(message, dict) else message
        success = False
        dead_sockets: List[WebSocket] = []

        for ws in sockets_to_send:
            try:
                await ws.send_text(payload)
                success = True
            except Exception:
                dead_sockets.append(ws)

        for ws in dead_sockets:
            await self.disconnect(ws, device_id)

        return success

    async def broadcast(self, message: Dict[str, Any], exclude_device_id: Optional[str] = None) -> None:
        """
        Broadcasts a message to all connected peers, optionally excluding a sender device.
        """
        all_sockets: List[tuple[str, WebSocket]] = []
        async with self._lock:
            for did, sockets in self._device_sockets.items():
                if exclude_device_id and did == exclude_device_id:
                    continue
                for ws in sockets:
                    all_sockets.append((did, ws))

        if not all_sockets:
            return

        payload = json.dumps(message) if isinstance(message, dict) else message
        dead_sockets: List[tuple[WebSocket, str]] = []

        for did, ws in all_sockets:
            try:
                await ws.send_text(payload)
            except Exception:
                dead_sockets.append((ws, did))

        for ws, did in dead_sockets:
            await self.disconnect(ws, did)

    async def broadcast_device_update(self, devices: List[Dict[str, Any]]) -> None:
        """
        Broadcasts the current list of online devices to all connected peers.
        """
        await self.broadcast({
            "type": "device_list",
            "devices": devices
        })

    async def relay_signaling(
        self,
        target_device_id: str,
        sender_device_id: str,
        msg_type: str,
        payload_data: Any
    ) -> bool:
        """
        Pass-through relay for WebRTC signaling (offer, answer, ice_candidate, peer_status).
        """
        return await self.send_to_device(target_device_id, {
            "type": msg_type,
            "sender_id": sender_device_id,
            "target_id": target_device_id,
            "data": payload_data
        })


# Global WebSocket manager instance
ws_manager = WebSocketManager()
