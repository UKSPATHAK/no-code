"""
ShareBox - Network Utilities
Local IP detection, Hostname resolution, and Network diagnostics
No internet access required.
"""

import socket
from typing import Dict, Any


def get_local_ip() -> str:
    """
    Determines the host machine's primary local LAN / Hotspot IP address.
    Uses socket routing query without sending any external packets.
    Works completely offline on Wi-Fi and mobile hotspots.
    """
    # Probe route for standard private subnets
    for probe_addr in ["10.255.255.255", "192.168.255.255", "172.31.255.255", "8.8.8.8"]:
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.settimeout(0.2)
                # Connecting a UDP socket does not transmit packets; it only triggers OS interface routing
                s.connect((probe_addr, 1))
                ip = s.getsockname()[0]
                if ip and not ip.startswith("127."):
                    return ip
        except Exception:
            continue

    # Fallback to hostname lookup
    try:
        hostname = socket.gethostname()
        ip = socket.gethostbyname(hostname)
        if ip and not ip.startswith("127."):
            return ip
    except Exception:
        pass

    return "127.0.0.1"


def get_hostname() -> str:
    """Returns the computer's local hostname."""
    try:
        return socket.gethostname()
    except Exception:
        return "ShareBox-Host"


def get_network_info(port: int = 8000) -> Dict[str, Any]:
    """
    Gathers local network configuration metadata for frontend display and QR code generation.
    """
    local_ip = get_local_ip()
    hostname = get_hostname()
    is_lan = local_ip != "127.0.0.1"

    return {
        "hostname": hostname,
        "local_ip": local_ip,
        "port": port,
        "local_url": f"http://localhost:{port}",
        "network_url": f"http://{local_ip}:{port}",
        "network_available": is_lan,
        "internet_required": False,
        "protocol": "http"
    }


def print_startup_banner(local_ip: str, port: int) -> None:
    """
    Prints a clean startup banner to the terminal with URLs for easy access.
    Uses ASCII-safe formatting compatible with all Windows consoles.
    """
    local_url = f"http://localhost:{port}"
    network_url = f"http://{local_ip}:{port}"
    
    banner = f"""
======================================================================
  [+] ShareBox - Campus-Local File Sharing Server
  [*] Direct Peer-to-Peer & Local Wi-Fi / Hotspot Coordination
======================================================================

  [OK] Server Status: Online & Listening on 0.0.0.0:{port}
  [OK] Internet Required: NO (100% Campus-Local)

  >> Access on THIS device:
     {local_url}

  >> Access from ANY phone, laptop, or tablet on the same Wi-Fi / Hotspot:
     {network_url}

======================================================================
  Waiting for peer connections... Press Ctrl+C to stop.
======================================================================
"""
    try:
        print(banner)
    except UnicodeEncodeError:
        print(banner.encode("ascii", errors="replace").decode("ascii"))
