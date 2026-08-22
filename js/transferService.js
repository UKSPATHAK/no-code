/**
 * CampusDrop - Local Network Transfer Service Abstraction
 * 
 * This service provides a decoupled abstraction layer for local network peer discovery,
 * file transfer orchestration, transfer events, and local device state.
 * 
 * In production, this service can be wired directly to WebRTC DataChannels,
 * WebSocket local signaling, or a local HTTP server.
 */

class TransferService {
  constructor() {
    this.localDevice = {
      id: 'dev_local_mesh_01',
      name: "Umesh's Laptop",
      type: 'laptop', // laptop, smartphone, desktop, tablet
      ip: '192.168.1.5',
      port: 3000,
      networkName: 'Campus Wi-Fi (5 GHz)',
      isOnline: true,
      isVisible: true,
      avatar: '💻'
    };

    this.settings = {
      deviceName: "Umesh's Laptop",
      deviceType: 'laptop',
      networkVisibility: true,
      autoAccept: false,
      downloadLocation: 'Downloads/CampusDrop',
      maxTransferSizeMB: 2048,
      askBeforeReceiving: true,
      theme: 'dark'
    };

    this.peers = [
      {
        id: 'peer_01',
        name: "Rahul's Phone",
        type: 'smartphone',
        ip: '192.168.1.8',
        os: 'Android 14',
        status: 'online',
        signal: 92,
        lastSeen: 'Just now',
        avatar: '📱'
      },
      {
        id: 'peer_02',
        name: 'Library Computer PC-4',
        type: 'desktop',
        ip: '192.168.1.12',
        os: 'Ubuntu 24.04',
        status: 'online',
        signal: 85,
        lastSeen: '1 min ago',
        avatar: '🖥️'
      },
      {
        id: 'peer_03',
        name: "Priya's iPad Pro",
        type: 'tablet',
        ip: '192.168.1.15',
        os: 'iPadOS 17',
        status: 'online',
        signal: 95,
        lastSeen: 'Just now',
        avatar: '📟'
      },
      {
        id: 'peer_04',
        name: 'Prof. Verma Lab Workstation',
        type: 'desktop',
        ip: '192.168.1.20',
        os: 'Windows 11 Pro',
        status: 'online',
        signal: 78,
        lastSeen: '3 mins ago',
        avatar: '🖥️'
      }
    ];

    this.history = [
      {
        id: 'tx_hist_01',
        fileName: 'Operating_Systems_Module_3_Notes.pdf',
        fileSize: 18450000, // bytes (~17.6 MB)
        fileType: 'application/pdf',
        direction: 'sent',
        peerName: "Rahul's Phone",
        peerIp: '192.168.1.8',
        timestamp: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
        status: 'completed',
        transferSpeedMBps: 16.4,
        durationSeconds: 1.1
      },
      {
        id: 'tx_hist_02',
        fileName: 'Campus_Hackathon_Team_Roster.xlsx',
        fileSize: 4200000, // ~4 MB
        fileType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        direction: 'received',
        peerName: "Priya's iPad Pro",
        peerIp: '192.168.1.15',
        timestamp: new Date(Date.now() - 1000 * 60 * 70).toISOString(),
        status: 'completed',
        transferSpeedMBps: 21.2,
        durationSeconds: 0.2
      },
      {
        id: 'tx_hist_03',
        fileName: 'Algorithms_Lab_Assignment_4.zip',
        fileSize: 84200000, // ~80.3 MB
        fileType: 'application/zip',
        direction: 'sent',
        peerName: 'Library Computer PC-4',
        peerIp: '192.168.1.12',
        timestamp: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
        status: 'completed',
        transferSpeedMBps: 18.8,
        durationSeconds: 4.3
      },
      {
        id: 'tx_hist_04',
        fileName: 'Lecture_Recording_Neural_Networks.mp4',
        fileSize: 345000000, // ~329 MB
        fileType: 'video/mp4',
        direction: 'received',
        peerName: 'Prof. Verma Lab Workstation',
        peerIp: '192.168.1.20',
        timestamp: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
        status: 'completed',
        transferSpeedMBps: 24.5,
        durationSeconds: 14.1
      },
      {
        id: 'tx_hist_05',
        fileName: 'Project_Final_Presentation_Deck.pptx',
        fileSize: 45000000,
        fileType: 'application/vnd.ms-powerpoint',
        direction: 'sent',
        peerName: "Rahul's Phone",
        peerIp: '192.168.1.8',
        timestamp: new Date(Date.now() - 1000 * 60 * 720).toISOString(),
        status: 'failed',
        failureReason: 'Peer moved out of local Wi-Fi range',
        transferSpeedMBps: 12.1,
        durationSeconds: 2.0
      }
    ];

    this.activeTransfer = null;
    this.transferInterval = null;
    this.isPaused = false;
    this.listeners = {};

    this.loadPersistedData();
  }

  loadPersistedData() {
    try {
      const savedSettings = localStorage.getItem('campusdrop_settings');
      if (savedSettings) {
        this.settings = { ...this.settings, ...JSON.parse(savedSettings) };
        this.localDevice.name = this.settings.deviceName;
        this.localDevice.type = this.settings.deviceType;
        this.localDevice.isVisible = this.settings.networkVisibility;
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
      localStorage.setItem('campusdrop_settings', JSON.stringify(this.settings));
      localStorage.setItem('campusdrop_history', JSON.stringify(this.history));
    } catch (e) {
      console.warn('Could not write to localStorage:', e);
    }
  }

  // --- Event Emitter ---
  on(event, handler) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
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
          console.error(`Error in event listener for ${event}:`, err);
        }
      });
    }
  }

  // --- Device Management ---
  getLocalDeviceInfo() {
    return { ...this.localDevice, settings: { ...this.settings } };
  }

  updateLocalDevice(info) {
    this.localDevice = { ...this.localDevice, ...info };
    this.settings.deviceName = this.localDevice.name;
    this.settings.deviceType = this.localDevice.type;
    this.settings.networkVisibility = this.localDevice.isVisible;
    this.saveData();
    this.emit('localDeviceUpdated', this.localDevice);
  }

  async discoverDevices(forceRefresh = false) {
    this.emit('discoveryStarted');
    // Simulate realistic local ARP / mDNS Wi-Fi discovery delay
    await new Promise(resolve => setTimeout(resolve, 800));
    
    this.emit('discoveryFinished', [...this.peers]);
    return [...this.peers];
  }

  getPeerById(peerId) {
    return this.peers.find(p => p.id === peerId) || null;
  }

  // --- Outgoing Transfer Flow ---
  startTransfer({ targetPeerId, files }) {
    if (!files || files.length === 0) {
      throw new Error('Please select at least one file to transfer.');
    }

    const targetPeer = this.getPeerById(targetPeerId);
    if (!targetPeer) {
      throw new Error('Selected device is not online or unreachable on this network.');
    }

    const totalBytes = files.reduce((acc, f) => acc + (f.size || 1024 * 1024), 0);
    const transferId = 'tx_' + Date.now();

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
      status: 'transferring', // transferring, paused, completed, cancelled, failed
      startTime: Date.now(),
      isPaused: false
    };

    this.isPaused = false;
    this.emit('transferStarted', this.activeTransfer);

    // Start transfer simulation loop
    this.runTransferSimulation();
    return this.activeTransfer;
  }

  runTransferSimulation() {
    if (this.transferInterval) {
      clearInterval(this.transferInterval);
    }

    const updateIntervalMs = 150;
    // Simulate typical 5GHz local Wi-Fi speeds: 15 to 28 MB/s
    const baseSpeedMBps = 18.5 + (Math.random() * 8 - 4);
    const bytesPerSecond = baseSpeedMBps * 1024 * 1024;
    const bytesPerTick = (bytesPerSecond * updateIntervalMs) / 1000;

    this.transferInterval = setInterval(() => {
      if (!this.activeTransfer) {
        clearInterval(this.transferInterval);
        return;
      }

      if (this.activeTransfer.isPaused) {
        return;
      }

      // Add dynamic speed fluctuation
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

      // Check current file progression
      const filesCount = this.activeTransfer.files.length;
      const fileProgressSlice = this.activeTransfer.totalBytes / filesCount;
      const currentIdx = Math.min(
        filesCount - 1,
        Math.floor(this.activeTransfer.transferredBytes / fileProgressSlice)
      );
      this.activeTransfer.currentFileIndex = currentIdx;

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
      if (this.transferInterval) clearInterval(this.transferInterval);
      const cancelledTx = { ...this.activeTransfer, status: 'cancelled' };
      
      // Log to history as cancelled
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

    // Record in history
    const primaryFile = completedTx.files[0];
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
      durationSeconds: duration
    });

    this.emit('transferCompleted', completedTx);
  }

  // --- Incoming Transfer Simulation & Flow ---
  simulateIncomingTransfer(mockData = null) {
    const sampleIncoming = mockData || {
      id: 'in_tx_' + Date.now(),
      senderPeer: this.peers[0] || {
        name: "Rahul's Phone",
        type: 'smartphone',
        ip: '192.168.1.8',
        avatar: '📱'
      },
      files: [
        { name: 'Microprocessors_Lab_Code.c', size: 145000, type: 'text/x-c' },
        { name: 'Semester_6_Syllabus_Revised.pdf', size: 3400000, type: 'application/pdf' },
        { name: 'Campus_Drone_Footage_4K.mp4', size: 80655000, type: 'video/mp4' }
      ],
      totalSize: 84200000 // 84.2 MB
    };

    this.emit('incomingTransferRequested', sampleIncoming);
    return sampleIncoming;
  }

  acceptIncomingTransfer(incomingRequest) {
    const transferId = incomingRequest.id || ('in_tx_' + Date.now());
    const totalBytes = incomingRequest.totalSize || 84200000;

    this.activeTransfer = {
      id: transferId,
      direction: 'received',
      targetPeer: incomingRequest.senderPeer,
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
    this.runTransferSimulation();
  }

  rejectIncomingTransfer(incomingRequest) {
    this.recordHistoryEntry({
      fileName: incomingRequest.files[0]?.name || 'Incoming Transfer',
      fileSize: incomingRequest.totalSize || 0,
      fileType: incomingRequest.files[0]?.type || 'application/octet-stream',
      direction: 'received',
      peerName: incomingRequest.senderPeer?.name || 'Local Peer',
      peerIp: incomingRequest.senderPeer?.ip || '192.168.1.x',
      status: 'failed',
      failureReason: 'Transfer rejected by user',
      transferSpeedMBps: 0,
      durationSeconds: 0
    });

    this.emit('incomingTransferRejected', incomingRequest);
  }

  // --- History & Stats Management ---
  recordHistoryEntry(entry) {
    const newEntry = {
      id: 'tx_hist_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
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
      // Filter by direction or status
      if (filter === 'sent' && item.direction !== 'sent') return false;
      if (filter === 'received' && item.direction !== 'received') return false;
      if (filter === 'completed' && item.status !== 'completed') return false;
      if (filter === 'failed' && item.status !== 'failed' && item.status !== 'cancelled') return false;

      // Filter by search
      if (searchQuery && searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const matchesFile = item.fileName.toLowerCase().includes(q);
        const matchesPeer = item.peerName.toLowerCase().includes(q);
        const matchesIp = item.peerIp.toLowerCase().includes(q);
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
      filesSent: Math.max(12, sentCount),
      filesReceived: Math.max(8, receivedCount),
      totalBytesTransferred: Math.max(1400000000, totalBytes), // At least 1.4 GB for mock
      activeDevices: this.peers.filter(p => p.status === 'online').length
    };
  }

  // --- Settings ---
  getSettings() {
    return { ...this.settings };
  }

  saveSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    this.localDevice.name = this.settings.deviceName;
    this.localDevice.type = this.settings.deviceType;
    this.localDevice.isVisible = this.settings.networkVisibility;
    this.saveData();
    this.emit('settingsUpdated', this.settings);
  }
}

// Export singleton instance globally
window.transferService = new TransferService();
