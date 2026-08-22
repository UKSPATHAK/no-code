"""
ShareBox - Automated Backend Verification Suite
Tests REST APIs, Device Discovery, Transfer Lifecycles, Streaming Uploads, and WebSocket Events.
"""

import io
import json
from fastapi.testclient import TestClient
from main import app
from device_manager import device_manager
from transfer_manager import transfer_manager


def test_network_endpoint():
    """Verify /api/network returns local IP and valid connection URLs."""
    with TestClient(app) as client:
        res = client.get("/api/network")
        assert res.status_code == 200
        data = res.json()
        assert "local_ip" in data
        assert "port" in data
        assert "hostname" in data
        assert data["local_url"].startswith("http://")
        assert data["network_url"].startswith("http://")
        print("[PASS] /api/network verified:", data["network_url"])


def test_device_registration_and_discovery():
    """Verify registering multiple campus peers and discovery listing."""
    with TestClient(app) as client:
        # Register Laptop (Device A)
        res_a = client.post("/api/devices/register", json={
            "name": "Alex's ThinkPad",
            "type": "laptop",
            "os": "Linux Ubuntu 24",
            "avatar": "💻"
        })
        assert res_a.status_code == 200
        dev_a = res_a.json()
        assert dev_a["success"] is True
        id_a = dev_a["device_id"]

        # Register Smartphone (Device B)
        res_b = client.post("/api/devices/register", json={
            "name": "Sam's Pixel 8",
            "type": "smartphone",
            "os": "Android 14",
            "avatar": "📱"
        })
        assert res_b.status_code == 200
        dev_b = res_b.json()
        id_b = dev_b["device_id"]

        # List all online peers
        res_list = client.get("/api/devices")
        assert res_list.status_code == 200
        devices = res_list.json()["devices"]
        ids = [d["id"] for d in devices]
        assert id_a in ids
        assert id_b in ids

        # Send heartbeat
        res_hb = client.post(f"/api/devices/{id_a}/heartbeat")
        assert res_hb.status_code == 200
        assert res_hb.json()["success"] is True

        print(f"[PASS] Devices registered: {dev_a['device']['name']} ({id_a}) & {dev_b['device']['name']} ({id_b})")


def test_transfer_lifecycle_and_upload_download():
    """Verify transfer request, accept, streaming chunk upload, and download."""
    with TestClient(app) as client:
        # 1. Register peers
        dev1 = client.post("/api/devices/register", json={"name": "Sender Laptop", "type": "laptop"}).json()["device_id"]
        dev2 = client.post("/api/devices/register", json={"name": "Receiver Phone", "type": "smartphone"}).json()["device_id"]

        # 2. Sender requests transfer
        tx_req = client.post("/api/transfers/request", json={
            "sender_id": dev1,
            "receiver_id": dev2,
            "files": [
                {"name": "Lab_Project_Notes.txt", "size": 1024, "type": "text/plain"}
            ],
            "total_size": 1024
        })
        assert tx_req.status_code == 200
        tx_data = tx_req.json()["transfer"]
        tx_id = tx_data["id"]
        assert tx_data["status"] == "pending"

        # 3. Receiver accepts
        tx_accept = client.post(f"/api/transfers/{tx_id}/accept", json={"device_id": dev2})
        assert tx_accept.status_code == 200
        assert tx_accept.json()["transfer"]["status"] == "accepted"

        # 4. Sender uploads file
        test_file_content = b"ShareBox campus test file payload - 100% local Wi-Fi!"
        file_tuple = ("Lab_Project_Notes.txt", io.BytesIO(test_file_content), "text/plain")

        upload_res = client.post(
            "/api/upload",
            data={
                "transfer_id": tx_id,
                "sender_id": dev1,
                "receiver_id": dev2
            },
            files={"file": file_tuple}
        )
        assert upload_res.status_code == 200
        upload_data = upload_res.json()
        assert upload_data["success"] is True
        assert upload_data["transfer_id"] == tx_id
        assert upload_data["size"] == len(test_file_content)

        # 5. Receiver downloads file
        download_res = client.get(f"/api/download/{tx_id}")
        assert download_res.status_code == 200
        assert download_res.content == test_file_content

        # 6. Verify transfer status is completed
        status_res = client.get(f"/api/transfers/{tx_id}")
        assert status_res.status_code == 200
        assert status_res.json()["transfer"]["status"] == "completed"

        # 7. Clean up file
        del_res = client.delete(f"/api/transfers/{tx_id}/file")
        assert del_res.status_code == 200

        print("[PASS] Full Transfer Lifecycle verified: Request -> Accept -> Upload -> Download -> Complete")


def test_websocket_signaling_and_events():
    """Verify WebSocket registration, state distribution, and heartbeat ping/pong."""
    with TestClient(app) as client:
        # Register a device first
        dev = client.post("/api/devices/register", json={"name": "WS Test Peer", "type": "tablet"}).json()
        dev_id = dev["device_id"]

        with client.websocket_connect(f"/ws?device_id={dev_id}") as websocket:
            # First message received is init_state
            init_msg = websocket.receive_json()
            assert init_msg["type"] == "init_state"
            assert "devices" in init_msg
            assert "network" in init_msg

            # Test Ping / Pong
            websocket.send_json({"type": "ping", "timestamp": 12345})
            pong_msg = websocket.receive_json()
            assert pong_msg["type"] == "pong"
            assert pong_msg["timestamp"] == 12345

            print("[PASS] WebSocket connection and signaling verified successfully!")


if __name__ == "__main__":
    print("Running ShareBox Backend Test Suite...")
    test_network_endpoint()
    test_device_registration_and_discovery()
    test_transfer_lifecycle_and_upload_download()
    test_websocket_signaling_and_events()
    print("\n[SUCCESS] ALL TESTS PASSED SUCCESSFULLY!")
