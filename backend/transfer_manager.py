"""
ShareBox - Transfer Manager
Coordinates file transfer lifecycle, metadata validation, chunked upload staging,
and secure file download management.
"""

import os
import re
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Dict, List, Optional
from config import UPLOAD_DIR
from models import Device, FileMetadata, Transfer, TransferStatus


def sanitize_filename(filename: str) -> str:
    """
    Sanitizes filenames to prevent directory traversal and filesystem attacks.
    Removes path separators, null bytes, and non-printable characters.
    """
    cleaned = os.path.basename(filename)
    cleaned = re.sub(r'[\\/*?:"<>|]', '_', cleaned)
    cleaned = re.sub(r'[\x00-\x1f\x7f-\x9f]', '', cleaned)
    return cleaned.strip() or f"file_{int(time.time())}"


class TransferManager:
    """
    In-memory registry and lifecycle orchestrator for campus file transfers.
    """
    def __init__(self):
        self._transfers: Dict[str, Transfer] = {}
        self._lock = Lock()

    def create_transfer(
        self,
        sender: Device,
        receiver: Device,
        files: List[FileMetadata],
        total_size: Optional[int] = None,
        custom_transfer_id: Optional[str] = None
    ) -> Transfer:
        """
        Creates a new pending transfer request.
        """
        computed_size = total_size or sum(f.size for f in files)
        tx_id = custom_transfer_id or f"tx_{uuid.uuid4().hex[:10]}"

        transfer = Transfer(
            id=tx_id,
            sender_id=sender.id,
            sender_name=sender.name,
            sender_ip=sender.ip,
            sender_avatar=sender.avatar,
            receiver_id=receiver.id,
            receiver_name=receiver.name,
            receiver_ip=receiver.ip,
            receiver_avatar=receiver.avatar,
            files=files,
            total_size=computed_size,
            transferred_bytes=0,
            progress=0,
            speed_mbps=0.0,
            status=TransferStatus.PENDING.value
        )

        with self._lock:
            self._transfers[tx_id] = transfer

        return transfer

    def get_transfer(self, transfer_id: str) -> Optional[Transfer]:
        """Retrieves a transfer by its ID."""
        with self._lock:
            return self._transfers.get(transfer_id)

    def get_all_transfers(self, device_id: Optional[str] = None) -> List[Transfer]:
        """
        Retrieves transfers, optionally filtered by participating device ID.
        """
        with self._lock:
            all_tx = list(self._transfers.values())

        if device_id:
            all_tx = [
                tx for tx in all_tx
                if tx.sender_id == device_id or tx.receiver_id == device_id
            ]

        # Sort newest first
        return sorted(all_tx, key=lambda t: t.created_at, reverse=True)

    def accept_transfer(self, transfer_id: str) -> Optional[Transfer]:
        """Marks a transfer as accepted by the recipient."""
        with self._lock:
            if transfer_id not in self._transfers:
                return None
            tx = self._transfers[transfer_id]
            tx.status = TransferStatus.ACCEPTED.value
            return tx

    def reject_transfer(self, transfer_id: str, reason: str = "Transfer declined by recipient") -> Optional[Transfer]:
        """Marks a transfer as rejected."""
        with self._lock:
            if transfer_id not in self._transfers:
                return None
            tx = self._transfers[transfer_id]
            tx.status = TransferStatus.REJECTED.value
            tx.failure_reason = reason
            tx.completed_at = datetime.now(timezone.utc).isoformat()
            return tx

    def cancel_transfer(self, transfer_id: str, reason: str = "Transfer cancelled") -> Optional[Transfer]:
        """Cancels an ongoing or pending transfer and cleans up any partial file."""
        with self._lock:
            if transfer_id not in self._transfers:
                return None
            tx = self._transfers[transfer_id]
            tx.status = TransferStatus.CANCELLED.value
            tx.failure_reason = reason
            tx.completed_at = datetime.now(timezone.utc).isoformat()

        # Clean temporary file if exists
        self.delete_transfer_file(transfer_id)
        return tx

    def update_progress(
        self,
        transfer_id: str,
        transferred_bytes: int,
        speed_mbps: float = 0.0
    ) -> Optional[Transfer]:
        """Updates transfer bytes progress and speed."""
        with self._lock:
            if transfer_id not in self._transfers:
                return None
            tx = self._transfers[transfer_id]
            tx.status = TransferStatus.TRANSFERRING.value
            tx.transferred_bytes = min(tx.total_size, transferred_bytes)
            if tx.total_size > 0:
                tx.progress = min(100, int((tx.transferred_bytes / tx.total_size) * 100))
            tx.speed_mbps = round(speed_mbps, 1)
            return tx

    def complete_transfer(
        self,
        transfer_id: str,
        file_path: Optional[str] = None,
        download_url: Optional[str] = None
    ) -> Optional[Transfer]:
        """Marks a transfer as successfully completed."""
        with self._lock:
            if transfer_id not in self._transfers:
                return None
            tx = self._transfers[transfer_id]
            tx.status = TransferStatus.COMPLETED.value
            tx.transferred_bytes = tx.total_size
            tx.progress = 100
            tx.completed_at = datetime.now(timezone.utc).isoformat()
            if file_path:
                tx.file_path = str(file_path)
            if download_url:
                tx.download_url = download_url
            return tx

    def fail_transfer(self, transfer_id: str, reason: str) -> Optional[Transfer]:
        """Marks a transfer as failed."""
        with self._lock:
            if transfer_id not in self._transfers:
                return None
            tx = self._transfers[transfer_id]
            tx.status = TransferStatus.FAILED.value
            tx.failure_reason = reason
            tx.completed_at = datetime.now(timezone.utc).isoformat()

        self.delete_transfer_file(transfer_id)
        return tx

    def get_upload_path_for_transfer(self, transfer_id: str, original_filename: str) -> Path:
        """
        Determines the safe filesystem path for an uploaded transfer payload in uploads/.
        """
        safe_name = sanitize_filename(original_filename)
        # Store in transfer-specific subdirectory to isolate multi-file archives or single files
        target_dir = UPLOAD_DIR / transfer_id
        target_dir.mkdir(parents=True, exist_ok=True)
        return target_dir / safe_name

    def delete_transfer_file(self, transfer_id: str) -> bool:
        """
        Removes the uploaded file and folder from uploads/ after successful download or cancellation.
        """
        target_dir = UPLOAD_DIR / transfer_id
        if target_dir.exists() and target_dir.is_dir():
            try:
                for item in target_dir.iterdir():
                    if item.is_file():
                        item.unlink(missing_ok=True)
                target_dir.rmdir()
                return True
            except Exception as e:
                print(f"[TransferManager] Error cleaning upload dir for {transfer_id}: {e}")
        return False

    def cleanup_old_files(self, max_age_seconds: int = 3600) -> int:
        """
        Deletes old upload directories that exceed the retention limit.
        """
        now = time.time()
        deleted_count = 0

        if not UPLOAD_DIR.exists():
            return 0

        for item in UPLOAD_DIR.iterdir():
            if item.is_dir():
                try:
                    mtime = item.stat().st_mtime
                    if now - mtime > max_age_seconds:
                        for child in item.iterdir():
                            if child.is_file():
                                child.unlink(missing_ok=True)
                        item.rmdir()
                        deleted_count += 1
                except Exception:
                    pass

        return deleted_count


# Global transfer manager instance
transfer_manager = TransferManager()
