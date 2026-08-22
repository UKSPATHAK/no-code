# 📦 ShareBox — Campus-Local Peer-to-Peer File Sharing

> **Share files, documents, archives, and videos instantly across your college campus or workspace over Wi-Fi / Hotspot. No internet. No cloud storage. No app installation required.**

---

## 🌟 Overview & Concept

**ShareBox** is a lightweight, zero-configuration local network file sharing platform designed to run on a student's laptop. Devices connected to the same Wi-Fi router or mobile hotspot can immediately discover each other, stage files, send transfer requests, and transfer files securely at full local LAN speeds (15–30+ MB/s).

```text
                    Same Wi-Fi / Mobile Hotspot Subnet
                                    │
           ┌────────────────────────┼────────────────────────┐
           │                        │                        │
       Device A                 Device B                 Device C
   (Host / Laptop)         (Android / iPhone)        (Campus Desktop)
  http://localhost:8000   http://192.168.1.24:8000  http://192.168.1.24:8000
           │                        │                        │
           └────────────► [ ShareBox Server ] ◄──────────────┘
                                    │
                            Python 3.11+ / FastAPI
                             WebSocket Coordinator
```

---

## ✨ Features

- **🚀 100% Offline & Local**: Zero internet access required. Works seamlessly over campus Wi-Fi, dorm routers, or a smartphone hotspot.
- **🔍 Instant Device Discovery**: Browsers auto-register over WebSockets and broadcast online/offline presence in real-time.
- **⚡ Fast Streaming Transfers**: Chunked file upload and download pipeline that streams data safely without memory bottlenecks on large files.
- **🛡️ Built-in Security**: Path traversal protection, filename sanitization, transfer ownership validation, and automatic temporary file cleanup.
- **📱 Responsive Mobile Web**: Works across Chrome, Safari, Firefox, and Edge on Android, iOS, Windows, macOS, and Linux.
- **📲 Dynamic QR Code**: Scan the on-screen QR code from any smartphone to instantly load ShareBox on the local network.
- **📡 WebRTC Signaling Ready**: Built-in signaling pass-through (`offer`, `answer`, `ice_candidate`) ready for direct peer-to-peer data channels.

---

## 📁 Project Structure

```text
sharebox/
│
├── frontend/
│   ├── index.html              # Main single-page web interface
│   ├── css/
│   │   └── styles.css          # Glassmorphism dark/light design system
│   └── js/
│       ├── app.js              # UI controller, routing & drag-and-drop
│       ├── components.js       # Toast engine, formatting & dynamic QR
│       └── transferService.js  # REST & WebSocket networking layer
│
├── backend/
│   ├── main.py                 # FastAPI application, REST & WebSocket routes
│   ├── config.py               # Host, port, directory & security settings
│   ├── models.py               # Pydantic data schemas & contracts
│   ├── websocket_manager.py    # Multi-client WebSocket coordinator
│   ├── device_manager.py       # Thread-safe in-memory peer discovery
│   ├── transfer_manager.py     # File transfer lifecycle & uploads storage
│   ├── network_utils.py        # LAN IP detection & startup diagnostics
│   ├── test_backend.py         # Automated verification test suite
│   └── requirements.txt        # Python dependencies
│
├── uploads/                    # Isolated temporary transfer storage
├── shared/                     # Shared campus resources
└── README.md                   # Project documentation
```

---

## 🚀 Quickstart Guide

### Prerequisites

- **Python 3.11+** installed
- Devices connected to the same **Wi-Fi network** or **Mobile Hotspot**

### 1. Setup Backend

Navigate to the `backend/` directory:

```bash
cd backend
```

Create and activate a virtual environment:

#### Windows (PowerShell)
```powershell
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
```

#### macOS / Linux
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 2. Start the Server

```bash
python main.py
```

The server will automatically detect your local LAN IP and display the startup banner:

```text
======================================================================
  [+] ShareBox - Campus-Local File Sharing Server
  [*] Direct Peer-to-Peer & Local Wi-Fi / Hotspot Coordination
======================================================================

  [OK] Server Status: Online & Listening on 0.0.0.0:8000
  [OK] Internet Required: NO (100% Campus-Local)

  >> Access on THIS device:
     http://localhost:8000

  >> Access from ANY phone, laptop, or tablet on the same Wi-Fi / Hotspot:
     http://192.168.1.24:8000

======================================================================
  Waiting for peer connections... Press Ctrl+C to stop.
======================================================================
```

---

## 📖 How to Share Files on Campus

1. **Host Starts Server**: One student starts the ShareBox server on their laptop.
2. **Connect Devices**: Connect other laptops or phones to the same Wi-Fi or turn on the laptop's Mobile Hotspot.
3. **Open in Browser**: Open `http://<laptop-ip>:8000` or scan the QR code from the host's screen.
4. **Choose Recipient**: Select the target peer from **Nearby Devices**.
5. **Stage Files**: Drag and drop any file, lab assignment, notes, or video.
6. **Send & Accept**: Click **Send Files**. The recipient receives an instant modal prompt on their screen.
7. **Download**: When the transfer finishes, the recipient's browser automatically downloads the file.

---

## 🔌 API & WebSocket Documentation

### REST Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/network` | Returns host IP, hostname, port, and network status |
| `POST` | `/api/devices/register` | Registers or updates a device session |
| `GET` | `/api/devices` | Lists all online devices |
| `POST` | `/api/devices/{id}/heartbeat` | Refreshes device heartbeat |
| `POST` | `/api/devices/{id}/disconnect` | Disconnects device and notifies peers |
| `POST` | `/api/transfers/request` | Initiates transfer request to recipient |
| `POST` | `/api/transfers/{id}/accept` | Recipient approves incoming transfer |
| `POST` | `/api/transfers/{id}/reject` | Recipient declines incoming transfer |
| `POST` | `/api/transfers/{id}/cancel` | Cancels active transfer |
| `GET` | `/api/transfers` | Lists transfer history logs |
| `POST` | `/api/upload` | Chunked streaming file upload handler |
| `GET` | `/api/download/{id}` | Downloads transferred file payload |
| `DELETE` | `/api/transfers/{id}/file` | Purges file from storage after download |

### WebSocket Events (`/ws`)

| Event Type | Direction | Description |
| :--- | :--- | :--- |
| `init_state` | Server → Client | Initial network info and active peers list |
| `device_list` | Server → Client | Real-time broadcast of connected peers |
| `transfer_request` | Server → Receiver | Incoming transfer prompt with file metadata |
| `transfer_response` | Server → Sender | Approval / rejection notification |
| `transfer_progress` | Client ↔ Server | Live progress percent, speed, and bytes |
| `transfer_complete` | Server → Clients | File ready with download URL |
| `offer` / `answer` / `ice_candidate` | Peer ↔ Peer | WebRTC direct P2P signaling relay |
| `ping` / `pong` | Client ↔ Server | Heartbeat keep-alive |

---

## 🧪 Running Automated Tests

Run the backend verification suite to test REST endpoints, streaming uploads, file downloads, and WebSockets:

```bash
cd backend
.\venv\Scripts\python.exe test_backend.py
```

---

## 🛡️ License

MIT License — Built for campus students and local peer-to-peer productivity.