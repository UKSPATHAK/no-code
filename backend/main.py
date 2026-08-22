"""
ShareBox - Main Application Entrypoint
FastAPI server providing REST APIs, WebSockets coordination, file upload/download,
and static frontend hosting for campus local networks.
"""

import os
import sys
import io
import json
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional, List

import qrcode

from fastapi import (
    FastAPI,
    WebSocket,
    WebSocketDisconnect,
    UploadFile,
    File,
    Form,
    HTTPException,
    Request,
    Response,
    status
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from config import (
    HOST,
    PORT,
    APP_NAME,
    APP_VERSION,
    APP_DESCRIPTION,
    UPLOAD_DIR,
    FRONTEND_DIR,
    MAX_UPLOAD_SIZE,
    HEARTBEAT_TIMEOUT,
    CLEANUP_INTERVAL,
    UPLOAD_RETENTION_SECONDS
)
from network_utils import get_local_ip, get_network_info, print_startup_banner
from models import (
    Device,
    DeviceRegisterRequest,
    DeviceUpdateRequest,
    TransferRequestCreate,
    TransferActionRequest,
    NetworkInfoResponse,
    TransferStatus
)
from device_manager import device_manager
from websocket_manager import ws_manager
from transfer_manager import transfer_manager, sanitize_filename


# ==============================================================================
# Lifespan Context Manager (Background Tasks & Startup Diagnostics)
# ==============================================================================

async def background_cleanup_loop():
    """Periodic loop to purge expired devices and old temporary upload files."""
    while True:
        try:
            await asyncio.sleep(CLEANUP_INTERVAL)

            # 1. Clean up inactive devices (heartbeat timeout)
            expired_devices = device_manager.cleanup_inactive_devices(timeout_seconds=HEARTBEAT_TIMEOUT)
            if expired_devices:
                for d in expired_devices:
                    print(f"[ShareBox] Device timed out / disconnected: {d.name} ({d.ip})")
                active_devices = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
                await ws_manager.broadcast_device_update(active_devices)

            # 2. Purge old temporary files in uploads/
            transfer_manager.cleanup_old_files(max_age_seconds=UPLOAD_RETENTION_SECONDS)
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[Background Task Error] {e}", file=sys.stderr)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # --- Startup ---
    local_ip = get_local_ip()
    print_startup_banner(local_ip, PORT)

    # Launch background maintenance task
    cleanup_task = asyncio.create_task(background_cleanup_loop())

    yield

    # --- Shutdown ---
    cleanup_task.cancel()
    try:
        await cleanup_task
    except asyncio.CancelledError:
        pass
    print("\n[ShareBox] Server shut down cleanly.")


# ==============================================================================
# FastAPI Initialization & Middleware
# ==============================================================================

app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description=APP_DESCRIPTION,
    lifespan=lifespan
)

# Allow all origins for seamless campus local LAN access across devices & ports
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Helper to determine caller's local IP address
def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


# ==============================================================================
# REST API: Network Information & QR Code Generation
# ==============================================================================

@app.get("/api/network", response_model=NetworkInfoResponse, tags=["Network"])
async def get_network():
    """
    Returns the host machine's local LAN IP, hostname, port, and connection URLs.
    """
    info = get_network_info(PORT)
    return NetworkInfoResponse(**info)


@app.get("/api/qr", tags=["Network"])
async def get_qr_image(url: Optional[str] = None):
    """
    Generates a crisp PNG QR code image for scanning directly from mobile cameras.
    """
    target_url = url or get_network_info(PORT)["network_url"]
    try:
        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=8,
            border=4,
        )
        qr.add_data(target_url)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        buf.seek(0)
        return Response(content=buf.getvalue(), media_type="image/png")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"QR generation failed: {e}")


# ==============================================================================
# REST API: Device Discovery & Registration
# ==============================================================================

@app.post("/api/devices/register", tags=["Devices"])
async def register_device(request: Request, body: DeviceRegisterRequest):
    """
    Registers a new device or updates an existing session.
    Broadcasts the updated peer list to all connected browsers.
    """
    client_ip = get_client_ip(request)
    device = device_manager.register_device(body, client_ip=client_ip, port=PORT)

    device_type_label = "Phone" if device.type in ("smartphone", "tablet") else "Device"
    print(f"\n[ShareBox] {device_type_label} connected: {device.name} ({device.ip}) [ID: {device.id}]")
    print(f"[ShareBox] Session established for {device.name}")

    # Broadcast updated device list to everyone
    all_devices = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
    await ws_manager.broadcast_device_update(all_devices)

    return {
        "success": True,
        "device_id": device.id,
        "device": device.to_dict()
    }


@app.get("/api/devices", tags=["Devices"])
async def list_devices(exclude_id: Optional[str] = None):
    """
    Lists all currently active devices on the local network.
    """
    devices = device_manager.get_all_devices(exclude_id=exclude_id, active_only=True)
    return {
        "success": True,
        "devices": [d.to_dict() for d in devices],
        "count": len(devices)
    }


@app.post("/api/devices/{device_id}/heartbeat", tags=["Devices"])
async def device_heartbeat(device_id: str):
    """
    Refreshes the heartbeat timestamp for an active device.
    """
    success = device_manager.update_heartbeat(device_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device not found. Please re-register."
        )
    return {"success": True, "device_id": device_id}


@app.post("/api/devices/{device_id}/update", tags=["Devices"])
async def update_device_info(device_id: str, body: DeviceUpdateRequest):
    """
    Updates device friendly name, type, or avatar.
    """
    updated = device_manager.update_device(device_id, body)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device not found."
        )

    all_devices = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
    await ws_manager.broadcast_device_update(all_devices)

    return {"success": True, "device": updated.to_dict()}


@app.post("/api/devices/{device_id}/disconnect", tags=["Devices"])
async def disconnect_device(device_id: str):
    """
    Explicitly removes a device when leaving the network.
    """
    removed = device_manager.remove_device(device_id)
    if removed:
        all_devices = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
        await ws_manager.broadcast_device_update(all_devices)
    return {"success": True}


# ==============================================================================
# REST API: Transfer Management & Coordination
# ==============================================================================

@app.post("/api/transfers/request", tags=["Transfers"])
async def create_transfer_request(body: TransferRequestCreate):
    """
    Initiates a new file transfer request from sender to receiver.
    Sends a real-time notification to the receiver device via WebSocket.
    """
    sender = device_manager.get_device(body.sender_id)
    receiver = device_manager.get_device(body.receiver_id)

    if not sender:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sender device '{body.sender_id}' not registered."
        )
    if not receiver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Receiver device '{body.receiver_id}' is not online."
        )

    transfer = transfer_manager.create_transfer(
        sender=sender,
        receiver=receiver,
        files=body.files,
        total_size=body.total_size,
        custom_transfer_id=body.transfer_id
    )

    # Dispatch transfer_request event to receiver over WebSocket
    incoming_payload = {
        "type": "transfer_request",
        "transfer_id": transfer.id,
        "sender": {
            "id": sender.id,
            "name": sender.name,
            "type": sender.type,
            "ip": sender.ip,
            "avatar": sender.avatar
        },
        "files": [f.model_dump() for f in transfer.files],
        "total_size": transfer.total_size,
        "created_at": transfer.created_at
    }
    await ws_manager.send_to_device(receiver.id, incoming_payload)

    return {
        "success": True,
        "transfer": transfer.to_dict()
    }


@app.post("/api/transfers/{transfer_id}/accept", tags=["Transfers"])
async def accept_transfer(transfer_id: str, body: Optional[TransferActionRequest] = None):
    """
    Receiver accepts the transfer request.
    Notifies sender via WebSocket so file streaming can begin.
    """
    transfer = transfer_manager.accept_transfer(transfer_id)
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer not found."
        )

    # Notify sender that recipient accepted
    await ws_manager.send_to_device(transfer.sender_id, {
        "type": "transfer_response",
        "transfer_id": transfer.id,
        "status": "accepted",
        "receiver": {
            "id": transfer.receiver_id,
            "name": transfer.receiver_name
        }
    })

    return {"success": True, "transfer": transfer.to_dict()}


@app.post("/api/transfers/{transfer_id}/reject", tags=["Transfers"])
async def reject_transfer(transfer_id: str, body: Optional[TransferActionRequest] = None):
    """
    Receiver rejects the transfer request.
    """
    reason = body.reason if body and body.reason else "Transfer declined by recipient"
    transfer = transfer_manager.reject_transfer(transfer_id, reason=reason)
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer not found."
        )

    # Notify sender that recipient rejected
    await ws_manager.send_to_device(transfer.sender_id, {
        "type": "transfer_response",
        "transfer_id": transfer.id,
        "status": "rejected",
        "reason": reason
    })

    return {"success": True, "transfer": transfer.to_dict()}


@app.post("/api/transfers/{transfer_id}/cancel", tags=["Transfers"])
async def cancel_transfer(transfer_id: str, body: Optional[TransferActionRequest] = None):
    """
    Cancels an active or pending transfer.
    """
    reason = body.reason if body and body.reason else "Transfer cancelled"
    transfer = transfer_manager.cancel_transfer(transfer_id, reason=reason)
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer not found."
        )

    cancel_event = {
        "type": "transfer_cancelled",
        "transfer_id": transfer.id,
        "reason": reason
    }
    await ws_manager.send_to_device(transfer.sender_id, cancel_event)
    await ws_manager.send_to_device(transfer.receiver_id, cancel_event)

    return {"success": True, "transfer": transfer.to_dict()}


@app.get("/api/transfers", tags=["Transfers"])
async def list_transfers(device_id: Optional[str] = None):
    """
    Lists transfer history records.
    """
    transfers = transfer_manager.get_all_transfers(device_id=device_id)
    return {
        "success": True,
        "transfers": [t.to_dict() for t in transfers],
        "count": len(transfers)
    }


@app.get("/api/transfers/{transfer_id}", tags=["Transfers"])
async def get_transfer_status(transfer_id: str):
    """
    Returns real-time status of a specific transfer.
    """
    transfer = transfer_manager.get_transfer(transfer_id)
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer not found."
        )
    return {"success": True, "transfer": transfer.to_dict()}


# ==============================================================================
# REST API: File Upload (Streaming / Chunked) & File Download
# ==============================================================================

@app.post("/api/upload", tags=["Files"])
async def upload_file(
    file: UploadFile = File(...),
    transfer_id: str = Form(...),
    sender_id: str = Form(...),
    receiver_id: str = Form(...)
):
    """
    Accepts file payload via chunked streaming to uploads/.
    Calculates progress, marks transfer as completed, and notifies the receiver.
    """
    transfer = transfer_manager.get_transfer(transfer_id)
    if not transfer:
        # Create transfer record if not pre-registered
        sender = device_manager.get_device(sender_id) or Device(
            id=sender_id, name="Sender", ip="127.0.0.1"
        )
        receiver = device_manager.get_device(receiver_id) or Device(
            id=receiver_id, name="Receiver", ip="127.0.0.1"
        )
        from models import FileMetadata
        transfer = transfer_manager.create_transfer(
            sender=sender,
            receiver=receiver,
            files=[FileMetadata(name=file.filename or "file", size=file.size or 0)],
            custom_transfer_id=transfer_id
        )

    original_filename = file.filename or "uploaded_file"
    save_path = transfer_manager.get_upload_path_for_transfer(transfer_id, original_filename)

    # Stream write chunks to disk to protect RAM on large files
    total_written = 0
    chunk_size = 1024 * 512  # 512 KB chunks

    try:
        with open(save_path, "wb") as buffer:
            while True:
                chunk = await file.read(chunk_size)
                if not chunk:
                    break
                total_written += len(chunk)
                if total_written > MAX_UPLOAD_SIZE:
                    save_path.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"File exceeds maximum allowed size ({MAX_UPLOAD_SIZE // (1024*1024)} MB)."
                    )
                buffer.write(chunk)
    except Exception as e:
        transfer_manager.fail_transfer(transfer_id, str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"File upload write failure: {e}"
        )

    download_url = f"/api/download/{transfer_id}"
    completed_tx = transfer_manager.complete_transfer(
        transfer_id=transfer_id,
        file_path=str(save_path),
        download_url=download_url
    )

    # Notify receiver that file is ready to download!
    complete_event = {
        "type": "transfer_complete",
        "transfer_id": transfer_id,
        "filename": original_filename,
        "size": total_written,
        "download_url": download_url,
        "sender": {
            "id": transfer.sender_id,
            "name": transfer.sender_name
        }
    }
    await ws_manager.send_to_device(transfer.receiver_id, complete_event)
    await ws_manager.send_to_device(transfer.sender_id, complete_event)

    return {
        "success": True,
        "transfer_id": transfer_id,
        "filename": original_filename,
        "size": total_written,
        "download_url": download_url
    }


@app.get("/api/download/{transfer_id}", tags=["Files"])
async def download_file(transfer_id: str):
    """
    Downloads the transferred file payload for the receiving device.
    """
    target_dir = UPLOAD_DIR / transfer_id
    if not target_dir.exists() or not target_dir.is_dir():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File or transfer expired/not found."
        )

    files = list(target_dir.iterdir())
    if not files:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No files available for this transfer."
        )

    file_to_send = files[0]
    return FileResponse(
        path=str(file_to_send),
        filename=file_to_send.name,
        media_type="application/octet-stream"
    )


@app.delete("/api/transfers/{transfer_id}/file", tags=["Files"])
async def delete_downloaded_file(transfer_id: str):
    """
    Deletes the temporary file from uploads/ after download.
    """
    deleted = transfer_manager.delete_transfer_file(transfer_id)
    return {"success": deleted}


# ==============================================================================
# WebSocket Endpoint: Real-Time Signaling & Coordination
# ==============================================================================

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, device_id: Optional[str] = None):
    """
    Persistent WebSocket connection endpoint for real-time peer discovery,
    transfer prompts, progress synchronization, and WebRTC signaling.
    """
    await websocket.accept()

    # Track active device ID for this socket session
    active_device_id = device_id or f"temp_{os.urandom(4).hex()}"
    await ws_manager.connect(websocket, active_device_id)

    try:
        # Send initial network state and online peers to newly connected client
        all_devices = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
        await websocket.send_text(json.dumps({
            "type": "init_state",
            "device_id": active_device_id,
            "devices": all_devices,
            "network": get_network_info(PORT)
        }))

        while True:
            raw_data = await websocket.receive_text()
            try:
                msg = json.loads(raw_data)
            except Exception:
                continue

            msg_type = msg.get("type", "")

            # 1. Device Registration / Identity Sync
            if msg_type == "register":
                new_id = msg.get("device_id")
                if new_id and new_id != active_device_id:
                    await ws_manager.disconnect(websocket, active_device_id)
                    active_device_id = new_id
                    await ws_manager.connect(websocket, active_device_id)

                device_manager.update_heartbeat(active_device_id)
                all_devs = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
                await ws_manager.broadcast_device_update(all_devs)

            # 2. Heartbeat Ping / Pong
            elif msg_type in ("ping", "heartbeat"):
                device_manager.update_heartbeat(active_device_id)
                await websocket.send_text(json.dumps({"type": "pong", "timestamp": msg.get("timestamp")}))

            # 3. Transfer Progress Broadcast
            elif msg_type == "transfer_progress":
                tx_id = msg.get("transfer_id")
                target_id = msg.get("target_id")
                progress = msg.get("progress", 0)
                speed = msg.get("speed_mbps", 0.0)
                transferred = msg.get("transferred_bytes", 0)

                if tx_id:
                    transfer_manager.update_progress(tx_id, transferred, speed)

                if target_id:
                    await ws_manager.send_to_device(target_id, {
                        "type": "transfer_progress",
                        "transfer_id": tx_id,
                        "progress": progress,
                        "speed_mbps": speed,
                        "transferred_bytes": transferred,
                        "total_bytes": msg.get("total_bytes")
                    })

            # 4. WebRTC Signaling Relay (Offer, Answer, ICE Candidate)
            elif msg_type in ("offer", "answer", "ice_candidate", "peer_connected", "peer_disconnected"):
                target_id = msg.get("target_id")
                if target_id:
                    await ws_manager.relay_signaling(
                        target_device_id=target_id,
                        sender_device_id=active_device_id,
                        msg_type=msg_type,
                        payload_data=msg.get("data")
                    )

            # 5. Device Metadata Update
            elif msg_type == "device_update":
                device_manager.update_heartbeat(active_device_id)
                all_devs = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
                await ws_manager.broadcast_device_update(all_devs)

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[WebSocket Error on device {active_device_id}]: {e}", file=sys.stderr)
    finally:
        disconnected_id = await ws_manager.disconnect(websocket, active_device_id)
        if disconnected_id:
            all_devices = [d.to_dict() for d in device_manager.get_all_devices(active_only=True)]
            await ws_manager.broadcast_device_update(all_devices)


# ==============================================================================
# Static Frontend Hosting
# ==============================================================================

# Serve static frontend files if directory exists
if FRONTEND_DIR.exists() and (FRONTEND_DIR / "index.html").exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
elif (Path(__file__).parent.parent / "index.html").exists():
    app.mount("/", StaticFiles(directory=str(Path(__file__).parent.parent), html=True), name="frontend")


# ==============================================================================
# Direct CLI Runner
# ==============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=HOST,
        port=PORT,
        reload=False,
        log_level="info"
    )
