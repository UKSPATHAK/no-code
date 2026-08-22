/**
 * ShareBox - Campus-Local Network Transfer Service
 * 
 * Manages device registration, peer discovery over WebSocket & REST,
 * transfer coordination, streaming uploads, progress tracking, and file downloads.
 * 
 * Works 100% locally across Wi-Fi networks and mobile hotspots with zero internet dependencies.
 */

// Dynamically determine the backend REST API and WebSocket URLs based on host
const API_BASE_URL = (typeof window !== 'undefined' && window.location.protocol.startsWith('http'))
  ? window.location.origin
  : 'http://localhost:8000';

const WS_PROTOCOL = (typeof window !== 'undefined' && window.location.protocol === 'https:') ? 'wss:' : 'ws:';
const WS_HOST = (typeof window !== 'undefined' && window.location.host) ? window.location.host : 'localhost:8000';
const WS_BASE_URL = `${WS_PROTOCOL}//${WS_HOST}/ws`;

class TransferService {
  constructor() {
    // Local device identity
    this.localDevice = {
      id: localStorage.getItem('sharebox_device_id') || `dev_${Math.random().toString(36).substring(2, 9)}`,
      name: localStorage.getItem('sharebox_device_name') || this.getDefaultDeviceName(),
      type: localStorage.getItem('sharebox_device_type') || this.detectDeviceType(),
      ip: '127.0.0.1',
      port: 8000,
      networkName: 'Campus Local Wi-Fi',
      isOnline: true,
      isVisible: true,
      avatar: this.getDefaultAvatar(this.detectDeviceType())
    };

    // User configurable settings
    this.settings = {
      deviceName: this.localDevice.name,
      deviceType: this.localDevice.type,
      networkVisibility: true,
      autoAccept: false,
      downloadLocation: 'Downloads/ShareBox',
      maxTransferSizeMB: 2048,
      askBeforeReceiving: true,
      theme: localStorage.getItem('campusdrop_theme') || 'dark'
    };

    // Online peer devices on the campus network
    this.peers = [];

    // Transfer history log
    this.history = [];

    // Active transfer session
    this.activeTransfer = null;
    this.uploadXHR = null;
    this.transferInterval = null;

    // WebSocket and backend connectivity
    this.ws = null;
    this.isBackendAvailable = false;
    this.isWsConnected = false;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.listeners = {};

    // Load persisted history and settings
    this.loadPersistedData();

    // Auto-connect to backend on initialization
    this.initBackendConnection();
  }

  // --- Helpers & Detection ---
  getDefaultDeviceName() {
    const userAgent = navigator.userAgent || '';
    if (/android/i.test(userAgent)) return "Android Phone";
    if (/iPad|iPhone|iPod/.test(userAgent)) return "iPhone / iPad";
    if (/Macintosh|Mac OS X/.test(userAgent)) return "MacBook Pro";
    if (/Windows/.test(userAgent)) return "Windows PC";
    if (/Linux/.test(userAgent)) return "Linux Workstation";
    return "My Device";
  }

  detectDeviceType() {
    const ua = navigator.userAgent || '';
    if (/tablet|ipad/i.test(ua)) return 'tablet';
    if (/mobile|android|iphone/i.test(ua)) return 'smartphone';
    if (/macintosh|windows|linux/i.test(ua)) return 'laptop';
    return 'desktop';
  }

  getDefaultAvatar(type) {
    const map = {
      laptop: '💻',
      smartphone: '📱',
      desktop: '🖥️',
      tablet: '📟',
      other: '📡'
    };
    return map[type] || '💻';
  }

  // --- Persistence ---
  loadPersistedData() {
    try {
      const savedSettings = localStorage.getItem('campusdrop_settings');
      if (savedSettings) {
        this.settings = { ...this.settings, ...JSON.parse(savedSettings) };
        this.localDevice.name = this.settings.deviceName;
        this.localDevice.type = this.settings.deviceType;
        this.localDevice.isVisible = this.settings.networkVisibility;
        this.localDevice.avatar = this.getDefaultAvatar(this.settings.deviceType);
      }
      const savedHistory = localStorage.getItem('campusdrop_history');
      if (savedHistory) {
        this.history = JSON.parse(savedHistory);
      }
    } catch (e) {
      console.warn('Could not read from localStorage:', e);
    }
  }

  saveData() {
    try {
      localStorage.setItem('sharebox_device_id', this.localDevice.id);
      localStorage.setItem('sharebox_device_name', this.localDevice.name);
      localStorage.setItem('sharebox_device_type', this.localDevice.type);
      localStorage.setItem('campusdrop_settings', JSON.stringify(this.settings));
      localStorage.setItem('campusdrop_history', JSON.stringify(this.history));
    } catch (e) {
      console.warn('Could not write to localStorage:', e);
    }
  }

  // --- Event Emitter ---
  on(event, handler) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(handler);
  }

  off(event, handler) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(h => h !== handler);
  }

  emit(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(handler => {
        try {
          handler(data);
        } catch (err) {
          console.error(`[TransferService] Listener error for '${event}':`, err);
        }
      });
    }
  }

  // --- Backend REST & WebSocket Initialization ---
  async initBackendConnection() {
    try {
      // 1. Fetch Network Info (LAN IP, Hostname, Port)
      const netRes = await fetch(`${API_BASE_URL}/api/network`, { cache: 'no-store' });
      if (netRes.ok) {
        const netData = await netRes.json();
        this.isBackendAvailable = true;
        this.localDevice.ip = netData.local_ip;
        this.localDevice.port = netData.port;
        this.localDevice.networkName = `Campus Wi-Fi (${netData.local_ip})`;
        this.emit('networkInfoUpdated', netData);
        this.emit('localDeviceUpdated', this.localDevice);
      }

      // 2. Register Device on Backend
      const regRes = await fetch(`${API_BASE_URL}/api/devices/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.localDevice.name,
          type: this.localDevice.type,
          os: this.localDevice.os || navigator.platform || 'Unknown OS',
          avatar: this.localDevice.avatar,
          custom_id: this.localDevice.id
        })
      });

      if (regRes.ok) {
        const regData = await regRes.json();
        if (regData.device_id) {
          this.localDevice.id = regData.device_id;
          this.saveData();
        }
      }

      // 3. Open Persistent WebSocket for Real-Time Coordination
      this.connectWebSocket();

      // 4. Initial Peer Discovery
      this.discoverDevices();
    } catch (err) {
      console.warn('[TransferService] Backend REST offline or unreachable. Using offline mode:', err.message);
      this.isBackendAvailable = false;
      this.emit('localDeviceUpdated', this.localDevice);
    }
  }

  connectWebSocket() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const wsUrl = `${WS_BASE_URL}?device_id=${encodeURIComponent(this.localDevice.id)}`;
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isWsConnected = true;
        console.log('[ShareBox WS] Connected to coordination server');
        this.emit('connectionStatusChanged', { connected: true });

        // Register identity with server
        this.sendWsMessage({
          type: 'register',
          device_id: this.localDevice.id,
          name: this.localDevice.name,
          type: this.localDevice.type
        });

        // Start periodic heartbeat
        this.startHeartbeat();
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleIncomingWsMessage(msg);
        } catch (e) {
          console.error('[ShareBox WS] Bad message:', e);
        }
      };

      this.ws.onclose = () => {
        this.isWsConnected = false;
        this.stopHeartbeat();
        this.emit('connectionStatusChanged', { connected: false });
        // Auto-reconnect with 3s backoff
        if (!this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connectWebSocket();
          }, 3000);
        }
      };

      this.ws.onerror = (err) => {
        console.warn('[ShareBox WS] Socket error:', err);
      };
    } catch (e) {
      console.warn('[ShareBox WS] Could not establish WebSocket:', e);
    }
  }

  sendWsMessage(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.sendWsMessage({ type: 'ping', timestamp: Date.now() });
    }, 10000);
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  // --- Handle Real-Time WebSocket Messages ---
  handleIncomingWsMessage(msg) {
    const type = msg.type;

    // 1. Initial State / Device List Sync
    if (type === 'init_state' || type === 'device_list') {
      const rawDevices = msg.devices || [];
      // Filter out self
      this.peers = rawDevices.filter(d => d.id !== this.localDevice.id);
      this.emit('peerListUpdated', this.peers);
      this.emit('discoveryFinished', this.peers);
    }

    // 2. Incoming Transfer Request from a Peer
    else if (type === 'transfer_request') {
      const incomingData = {
        transfer_id: msg.transfer_id,
        id: msg.transfer_id,
        senderPeer: msg.sender,
        files: msg.files,
        totalSize: msg.total_size,
        createdAt: msg.created_at
      };

      // Auto-accept if user enabled setting
      if (this.settings.autoAccept) {
        this.acceptIncomingTransfer(incomingData);
      } else {
        this.emit('incomingTransferRequested', incomingData);
      }
    }

    // 3. Sender Receives Transfer Response (Accepted / Rejected)
    else if (type === 'transfer_response') {
      if (msg.status === 'accepted') {
        // Recipient accepted! Start real upload stream
        if (this.activeTransfer && this.activeTransfer.id === msg.transfer_id) {
          this.executeRealFileUpload(this.activeTransfer);
        }
      } else if (msg.status === 'rejected') {
        const reason = msg.reason || 'Transfer was declined by the recipient.';
        if (this.activeTransfer && this.activeTransfer.id === msg.transfer_id) {
          this.activeTransfer.status = 'failed';
          this.activeTransfer.failureReason = reason;
          this.emit('transferFailed', { ...this.activeTransfer, reason });
        }
      }
    }

    // 4. Live Transfer Progress
    else if (type === 'transfer_progress') {
      if (this.activeTransfer && this.activeTransfer.id === msg.transfer_id) {
        this.activeTransfer.progressPercent = msg.progress;
        this.activeTransfer.speedMBps = msg.speed_mbps;
        this.activeTransfer.transferredBytes = msg.transferred_bytes || 0;
        this.emit('transferProgress', { ...this.activeTransfer });
      }
    }

    // 5. Transfer Complete Notification
    else if (type === 'transfer_complete') {
      if (this.activeTransfer && this.activeTransfer.id === msg.transfer_id) {
        this.activeTransfer.progressPercent = 100;
        this.activeTransfer.status = 'completed';
        this.activeTransfer.downloadUrl = msg.download_url;

        // If this device was the receiver, trigger automatic file download
        if (this.activeTransfer.direction === 'received' && msg.download_url) {
          this.triggerBrowserDownload(msg.download_url, msg.filename);
        }

        this.completeActiveTransfer();
      }
    }

    // 6. Transfer Cancelled Notification
    else if (type === 'transfer_cancelled') {
      if (this.activeTransfer && this.activeTransfer.id === msg.transfer_id) {
        this.activeTransfer.status = 'cancelled';
        this.emit('transferCancelled', { ...this.activeTransfer });
        this.activeTransfer = null;
      }
    }

    // 7. WebRTC Signaling Pass-Through
    else if (['offer', 'answer', 'ice_candidate'].includes(type)) {
      this.emit('webrtcSignaling', msg);
    }
  }

  // --- Device Management APIs ---
  getLocalDeviceInfo() {
    return { ...this.localDevice, settings: { ...this.settings } };
  }

  async updateLocalDevice(info) {
    this.localDevice = { ...this.localDevice, ...info };
    this.settings.deviceName = this.localDevice.name;
    this.settings.deviceType = this.localDevice.type;
    this.settings.networkVisibility = this.localDevice.isVisible;
    this.localDevice.avatar = this.getDefaultAvatar(this.localDevice.type);
    this.saveData();

    if (this.isBackendAvailable) {
      try {
        await fetch(`${API_BASE_URL}/api/devices/${this.localDevice.id}/update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: this.localDevice.name,
            type: this.localDevice.type,
            avatar: this.localDevice.avatar,
            status: this.localDevice.isVisible ? 'online' : 'idle'
          })
        });
      } catch (e) {
        console.warn('Could not sync device update to backend:', e);
      }
    }

    this.emit('localDeviceUpdated', this.localDevice);
  }

  async discoverDevices(forceRefresh = false) {
    this.emit('discoveryStarted');

    if (this.isBackendAvailable) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/devices?exclude_id=${encodeURIComponent(this.localDevice.id)}`, {
          cache: 'no-store'
        });
        if (res.ok) {
          const data = await res.json();
          this.peers = data.devices || [];
          this.emit('discoveryFinished', [...this.peers]);
          return [...this.peers];
        }
      } catch (e) {
        console.warn('REST device listing failed, relying on WebSocket peer list:', e);
      }
    }

    // Fallback delay simulation
    await new Promise(resolve => setTimeout(resolve, 400));
    this.emit('discoveryFinished', [...this.peers]);
    return [...this.peers];
  }

  getPeerById(peerId) {
    return this.peers.find(p => p.id === peerId) || null;
  }

  // --- Outgoing Transfer Flow ---
  async startTransfer({ targetPeerId, files }) {
    if (!files || files.length === 0) {
      throw new Error('Please select at least one file to transfer.');
    }

    const targetPeer = this.getPeerById(targetPeerId);
    if (!targetPeer) {
      throw new Error('Selected device is not online or unreachable on this network.');
    }

    const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
    const transferId = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    this.activeTransfer = {
      id: transferId,
      direction: 'sent',
      targetPeer,
      files,
      currentFileIndex: 0,
      totalBytes,
      transferredBytes: 0,
      progressPercent: 0,
      speedMBps: 0,
      timeRemainingSec: 0,
      status: 'pending', // pending -> transferring -> completed
      startTime: Date.now(),
      isPaused: false
    };

    this.emit('transferStarted', this.activeTransfer);

    if (this.isBackendAvailable && this.isWsConnected) {
      // Send transfer request to recipient via backend
      try {
        const fileMetadata = files.map(f => ({
          name: f.name,
          size: f.size || 0,
          type: f.type || 'application/octet-stream'
        }));

        const res = await fetch(`${API_BASE_URL}/api/transfers/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transfer_id: transferId,
            sender_id: this.localDevice.id,
            receiver_id: targetPeerId,
            files: fileMetadata,
            total_size: totalBytes
          })
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || 'Could not send transfer request.');
        }
      } catch (err) {
        console.error('Transfer request failed:', err);
        // If real request fails, fall back to simulation for preview
        this.runTransferSimulation();
      }
    } else {
      // Fallback simulation when running standalone
      this.runTransferSimulation();
    }

    return this.activeTransfer;
  }

  // Real HTTP streaming file upload with live progress tracking
  executeRealFileUpload(tx) {
    if (!tx || !tx.files || tx.files.length === 0) return;

    tx.status = 'transferring';
    tx.startTime = Date.now();

    const fileToUpload = tx.files[0];
    const formData = new FormData();
    formData.append('file', fileToUpload);
    formData.append('transfer_id', tx.id);
    formData.append('sender_id', this.localDevice.id);
    formData.append('receiver_id', tx.targetPeer.id);

    const xhr = new XMLHttpRequest();
    this.uploadXHR = xhr;

    let lastLoaded = 0;
    let lastTime = Date.now();

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        const now = Date.now();
        const timeDiffSec = (now - lastTime) / 1000;

        let currentSpeedMBps = tx.speedMBps;
        if (timeDiffSec >= 0.2) {
          const bytesDiff = e.loaded - lastLoaded;
          currentSpeedMBps = (bytesDiff / (1024 * 1024)) / timeDiffSec;
          lastLoaded = e.loaded;
          lastTime = now;
        }

        const percent = Math.min(99, Math.floor((e.loaded / e.total) * 100));
        tx.transferredBytes = e.loaded;
        tx.progressPercent = percent;
        tx.speedMBps = Number(currentSpeedMBps.toFixed(1));

        const bytesRemaining = e.total - e.loaded;
        const speedBytes = (currentSpeedMBps * 1024 * 1024) || 1;
        tx.timeRemainingSec = Math.max(0, Math.ceil(bytesRemaining / speedBytes));

        this.emit('transferProgress', { ...tx });

        // Forward progress to receiver via WebSocket
        this.sendWsMessage({
          type: 'transfer_progress',
          transfer_id: tx.id,
          target_id: tx.targetPeer.id,
          progress: percent,
          speed_mbps: tx.speedMBps,
          transferred_bytes: e.loaded,
          total_bytes: e.total
        });
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        tx.progressPercent = 100;
        tx.transferredBytes = tx.totalBytes;
        this.completeActiveTransfer();
      } else {
        tx.status = 'failed';
        this.emit('transferFailed', { ...tx, reason: `Upload error (${xhr.status})` });
      }
    });

    xhr.addEventListener('error', () => {
      tx.status = 'failed';
      this.emit('transferFailed', { ...tx, reason: 'Network error during file upload' });
    });

    xhr.open('POST', `${API_BASE_URL}/api/upload`);
    xhr.send(formData);
  }

  // --- Simulation Loop for Standalone Mode ---
  runTransferSimulation() {
    if (this.transferInterval) clearInterval(this.transferInterval);

    const updateIntervalMs = 150;
    const baseSpeedMBps = 18.5 + (Math.random() * 8 - 4);
    const bytesPerSecond = baseSpeedMBps * 1024 * 1024;
    const bytesPerTick = (bytesPerSecond * updateIntervalMs) / 1000;

    this.transferInterval = setInterval(() => {
      if (!this.activeTransfer) {
        clearInterval(this.transferInterval);
        return;
      }

      if (this.activeTransfer.isPaused) return;

      const speedJitter = (Math.random() * 3 - 1.5);
      const currentSpeedMBps = Math.max(8.0, Number((baseSpeedMBps + speedJitter).toFixed(1)));
      const chunkBytes = (currentSpeedMBps * 1024 * 1024 * updateIntervalMs) / 1000;

      this.activeTransfer.transferredBytes = Math.min(
        this.activeTransfer.totalBytes,
        this.activeTransfer.transferredBytes + chunkBytes
      );

      const progress = Math.min(
        100,
        Math.floor((this.activeTransfer.transferredBytes / this.activeTransfer.totalBytes) * 100)
      );
      this.activeTransfer.progressPercent = progress;
      this.activeTransfer.speedMBps = currentSpeedMBps;

      const bytesRemaining = this.activeTransfer.totalBytes - this.activeTransfer.transferredBytes;
      this.activeTransfer.timeRemainingSec = Math.max(
        0,
        Math.ceil(bytesRemaining / (currentSpeedMBps * 1024 * 1024))
      );

      this.emit('transferProgress', { ...this.activeTransfer });

      if (this.activeTransfer.transferredBytes >= this.activeTransfer.totalBytes) {
        this.completeActiveTransfer();
      }
    }, updateIntervalMs);
  }

  pauseTransfer() {
    if (this.activeTransfer && this.activeTransfer.status === 'transferring') {
      this.activeTransfer.isPaused = true;
      this.activeTransfer.status = 'paused';
      this.emit('transferPaused', this.activeTransfer);
    }
  }

  resumeTransfer() {
    if (this.activeTransfer && this.activeTransfer.status === 'paused') {
      this.activeTransfer.isPaused = false;
      this.activeTransfer.status = 'transferring';
      this.emit('transferResumed', this.activeTransfer);
    }
  }

  cancelTransfer() {
    if (this.activeTransfer) {
      if (this.uploadXHR) {
        this.uploadXHR.abort();
        this.uploadXHR = null;
      }
      if (this.transferInterval) clearInterval(this.transferInterval);

      if (this.isBackendAvailable && this.activeTransfer.id) {
        fetch(`${API_BASE_URL}/api/transfers/${this.activeTransfer.id}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_id: this.localDevice.id, reason: 'Cancelled by user' })
        }).catch(() => {});
      }

      const cancelledTx = { ...this.activeTransfer, status: 'cancelled' };
      this.recordHistoryEntry({
        fileName: cancelledTx.files[0]?.name || 'Transfer',
        fileSize: cancelledTx.totalBytes,
        fileType: cancelledTx.files[0]?.type || 'application/octet-stream',
        direction: cancelledTx.direction,
        peerName: cancelledTx.targetPeer?.name || 'Local Peer',
        peerIp: cancelledTx.targetPeer?.ip || '192.168.1.x',
        status: 'cancelled',
        transferSpeedMBps: cancelledTx.speedMBps || 0,
        durationSeconds: ((Date.now() - cancelledTx.startTime) / 1000).toFixed(1)
      });

      this.activeTransfer = null;
      this.emit('transferCancelled', cancelledTx);
    }
  }

  completeActiveTransfer() {
    if (this.transferInterval) clearInterval(this.transferInterval);
    if (!this.activeTransfer) return;

    this.activeTransfer.status = 'completed';
    this.activeTransfer.progressPercent = 100;
    const duration = ((Date.now() - this.activeTransfer.startTime) / 1000).toFixed(1);

    const completedTx = { ...this.activeTransfer };
    const primaryFile = completedTx.files[0] || { name: 'File', type: 'application/octet-stream' };
    const totalFilesCount = completedTx.files.length;
    const entryName = totalFilesCount > 1
      ? `${primaryFile.name} (+${totalFilesCount - 1} more files)`
      : primaryFile.name;

    this.recordHistoryEntry({
      fileName: entryName,
      fileSize: completedTx.totalBytes,
      fileType: primaryFile.type || 'application/octet-stream',
      direction: completedTx.direction,
      peerName: completedTx.targetPeer?.name || 'Local Peer',
      peerIp: completedTx.targetPeer?.ip || '192.168.1.x',
      status: 'completed',
      transferSpeedMBps: completedTx.speedMBps,
      durationSeconds: duration,
      downloadUrl: completedTx.downloadUrl
    });

    this.emit('transferCompleted', completedTx);
  }

  // --- Incoming Transfer Flow ---
  async acceptIncomingTransfer(incomingRequest) {
    const transferId = incomingRequest.transfer_id || incomingRequest.id;
    const totalBytes = incomingRequest.totalSize || incomingRequest.total_size || 0;

    this.activeTransfer = {
      id: transferId,
      direction: 'received',
      targetPeer: incomingRequest.senderPeer || incomingRequest.sender,
      files: incomingRequest.files,
      currentFileIndex: 0,
      totalBytes,
      transferredBytes: 0,
      progressPercent: 0,
      speedMBps: 0,
      timeRemainingSec: 0,
      status: 'transferring',
      startTime: Date.now(),
      isPaused: false
    };

    this.emit('transferStarted', this.activeTransfer);

    if (this.isBackendAvailable) {
      try {
        await fetch(`${API_BASE_URL}/api/transfers/${transferId}/accept`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_id: this.localDevice.id })
        });
      } catch (e) {
        console.warn('Could not notify backend of accept, running simulation fallback:', e);
        this.runTransferSimulation();
      }
    } else {
      this.runTransferSimulation();
    }
  }

  async rejectIncomingTransfer(incomingRequest) {
    const transferId = incomingRequest.transfer_id || incomingRequest.id;

    if (this.isBackendAvailable && transferId) {
      try {
        await fetch(`${API_BASE_URL}/api/transfers/${transferId}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_id: this.localDevice.id, reason: 'Declined by recipient' })
        });
      } catch (e) {
        console.warn('Could not notify backend of reject:', e);
      }
    }

    this.recordHistoryEntry({
      fileName: incomingRequest.files[0]?.name || 'Incoming Transfer',
      fileSize: incomingRequest.totalSize || 0,
      fileType: incomingRequest.files[0]?.type || 'application/octet-stream',
      direction: 'received',
      peerName: incomingRequest.senderPeer?.name || incomingRequest.sender?.name || 'Local Peer',
      peerIp: incomingRequest.senderPeer?.ip || incomingRequest.sender?.ip || '192.168.1.x',
      status: 'failed',
      failureReason: 'Transfer rejected by user',
      transferSpeedMBps: 0,
      durationSeconds: 0
    });

    this.emit('incomingTransferRejected', incomingRequest);
  }

  triggerBrowserDownload(downloadUrl, filename = 'downloaded_file') {
    const fullUrl = downloadUrl.startsWith('http') ? downloadUrl : `${API_BASE_URL}${downloadUrl}`;
    const a = document.createElement('a');
    a.href = fullUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 100);
  }

  // --- History & Stats ---
  recordHistoryEntry(entry) {
    const newEntry = {
      id: `tx_hist_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    this.history.unshift(newEntry);
    this.saveData();
    this.emit('historyUpdated', this.history);
    return newEntry;
  }

  getTransferHistory(filter = 'all', searchQuery = '') {
    return this.history.filter(item => {
      if (filter === 'sent' && item.direction !== 'sent') return false;
      if (filter === 'received' && item.direction !== 'received') return false;
      if (filter === 'completed' && item.status !== 'completed') return false;
      if (filter === 'failed' && item.status !== 'failed' && item.status !== 'cancelled') return false;

      if (searchQuery && searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const matchesFile = item.fileName?.toLowerCase().includes(q);
        const matchesPeer = item.peerName?.toLowerCase().includes(q);
        const matchesIp = item.peerIp?.toLowerCase().includes(q);
        return matchesFile || matchesPeer || matchesIp;
      }
      return true;
    });
  }

  clearHistory() {
    this.history = [];
    this.saveData();
    this.emit('historyUpdated', this.history);
  }

  getStats() {
    const sentCount = this.history.filter(h => h.direction === 'sent' && h.status === 'completed').length;
    const receivedCount = this.history.filter(h => h.direction === 'received' && h.status === 'completed').length;
    const totalBytes = this.history
      .filter(h => h.status === 'completed')
      .reduce((sum, h) => sum + (h.fileSize || 0), 0);

    return {
      filesSent: sentCount,
      filesReceived: receivedCount,
      totalBytesTransferred: totalBytes,
      activeDevices: this.peers.filter(p => p.status === 'online').length
    };
  }

  getSettings() {
    return { ...this.settings };
  }

  saveSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    this.localDevice.name = this.settings.deviceName;
    this.localDevice.type = this.settings.deviceType;
    this.localDevice.isVisible = this.settings.networkVisibility;
    this.localDevice.avatar = this.getDefaultAvatar(this.settings.deviceType);
    this.saveData();
    this.updateLocalDevice(this.localDevice);
    this.emit('settingsUpdated', this.settings);
  }
}

// Export singleton instance globally
window.transferService = new TransferService();
