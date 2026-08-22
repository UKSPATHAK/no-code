/**
 * ShareBox - Main Application Controller
 * Handles Navigation, Real Device Discovery, File Staging, WebSocket Events, Modals & Transfers
 */

document.addEventListener('DOMContentLoaded', () => {
  // Application State
  const state = {
    currentTab: 'home',
    stagedFiles: [],
    selectedPeerId: null,
    incomingRequest: null,
    isDevicesEmptyStateDemo: false
  };

  // DOM Elements
  const elements = {
    navLinks: document.querySelectorAll('.nav-link'),
    viewSections: document.querySelectorAll('.view-section'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    mobileMenuBtn: document.getElementById('mobile-menu-btn'),
    navMenu: document.getElementById('nav-menu'),

    // Top status badges
    navNetworkName: document.getElementById('nav-network-name'),
    navDeviceName: document.getElementById('nav-device-name'),

    // Hero & Home
    heroSendBtn: document.getElementById('hero-send-btn'),
    heroReceiveBtn: document.getElementById('hero-receive-btn'),
    qaSendCard: document.getElementById('qa-send-card'),
    qaReceiveCard: document.getElementById('qa-receive-card'),
    qaConnectCard: document.getElementById('qa-connect-card'),

    // Stats
    statSent: document.getElementById('stat-sent'),
    statReceived: document.getElementById('stat-received'),
    statData: document.getElementById('stat-data'),
    statDevices: document.getElementById('stat-devices'),

    // Devices Section
    devicesGrid: document.getElementById('devices-grid'),
    refreshDevicesBtn: document.getElementById('refresh-devices-btn'),
    toggleEmptyDevicesBtn: document.getElementById('toggle-empty-devices-btn'),

    // Send / File Staging Section
    dropzone: document.getElementById('dropzone'),
    fileInput: document.getElementById('file-input'),
    stagedFilesSection: document.getElementById('staged-files-section'),
    stagedFilesList: document.getElementById('staged-files-list'),
    stagedFilesCount: document.getElementById('staged-files-count'),
    stagedTotalSize: document.getElementById('staged-total-size'),
    addSampleFilesBtn: document.getElementById('add-sample-files-btn'),
    clearStagedFilesBtn: document.getElementById('clear-staged-files-btn'),
    peerPickerGrid: document.getElementById('peer-picker-grid'),
    startTransferBtn: document.getElementById('start-transfer-btn'),

    // Transfer Progress Section
    transferProgressView: document.getElementById('transfer-progress-view'),
    txTargetLabel: document.getElementById('tx-target-label'),
    txFileTitle: document.getElementById('tx-file-title'),
    txProgressBar: document.getElementById('tx-progress-bar'),
    txProgressPercent: document.getElementById('tx-progress-percent'),
    txTransferredBytes: document.getElementById('tx-transferred-bytes'),
    txSpeed: document.getElementById('tx-speed'),
    txRemainingTime: document.getElementById('tx-remaining-time'),
    txPauseBtn: document.getElementById('tx-pause-btn'),
    txCancelBtn: document.getElementById('tx-cancel-btn'),

    // Transfer Complete Card
    transferSuccessCard: document.getElementById('transfer-success-card'),
    txSuccessTarget: document.getElementById('tx-success-target'),
    txSuccessSize: document.getElementById('tx-success-size'),
    txSendMoreBtn: document.getElementById('tx-send-more-btn'),
    txViewHistoryBtn: document.getElementById('tx-view-history-btn'),

    // Receiver Screen
    receiverDeviceName: document.getElementById('receiver-device-name'),
    receiverLocalIp: document.getElementById('receiver-local-ip'),
    simulateIncomingBtn: document.getElementById('simulate-incoming-btn'),

    // QR Modal
    qrConnectBtn: document.getElementById('qr-connect-btn'),
    qrModal: document.getElementById('qr-modal'),
    qrCloseBtn: document.getElementById('qr-close-btn'),
    qrLocalIpText: document.getElementById('qr-local-ip-text'),
    copyQrAddressBtn: document.getElementById('copy-qr-address-btn'),

    // Incoming Request Modal
    incomingModal: document.getElementById('incoming-modal'),
    incomingSenderName: document.getElementById('incoming-sender-name'),
    incomingSenderIp: document.getElementById('incoming-sender-ip'),
    incomingFilesCount: document.getElementById('incoming-files-count'),
    incomingTotalSize: document.getElementById('incoming-total-size'),
    incomingAcceptBtn: document.getElementById('incoming-accept-btn'),
    incomingRejectBtn: document.getElementById('incoming-reject-btn'),

    // History Section
    historyList: document.getElementById('history-list'),
    historySearchInput: document.getElementById('history-search-input'),
    historyFilterPills: document.querySelectorAll('.history-filter-pill'),
    clearHistoryBtn: document.getElementById('clear-history-btn'),

    // Settings Section
    settingsForm: document.getElementById('settings-form'),
    settingDeviceName: document.getElementById('setting-device-name'),
    settingDeviceType: document.getElementById('setting-device-type'),
    settingVisibility: document.getElementById('setting-visibility'),
    settingAutoAccept: document.getElementById('setting-auto-accept'),
    settingDownloadLocation: document.getElementById('setting-download-location'),
    settingMaxSize: document.getElementById('setting-max-size')
  };

  // --- Initialize Application ---
  function initApp() {
    initTheme();
    bindEvents();
    renderHeaderInfo();
    renderStats();
    renderDevices();
    renderHistory();
    populateSettings();
    renderPeerPicker();
    renderStagedFiles();
    UI.refreshIcons();
  }

  // --- Theme Controller ---
  function initTheme() {
    const savedTheme = localStorage.getItem('campusdrop_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);
  }

  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('campusdrop_theme', nextTheme);
    updateThemeIcon(nextTheme);
    UI.showToast(`Switched to ${nextTheme === 'dark' ? 'Dark' : 'Light'} Mode`, 'info');
  }

  function updateThemeIcon(theme) {
    if (!elements.themeToggleBtn) return;
    elements.themeToggleBtn.innerHTML = theme === 'dark'
      ? '<i data-lucide="sun"></i>'
      : '<i data-lucide="moon"></i>';
    UI.refreshIcons();
  }

  // --- Header & Info Sync ---
  function renderHeaderInfo() {
    const device = window.transferService.getLocalDeviceInfo();
    const network = window.transferService.networkInfo || {};
    const localIp = network.local_ip || device.ip || '127.0.0.1';
    const port = network.port || device.port || 8000;
    const networkUrl = network.network_url || `http://${localIp}:${port}`;

    if (elements.navNetworkName) elements.navNetworkName.textContent = device.networkName || 'Campus Wi-Fi';
    if (elements.navDeviceName) elements.navDeviceName.textContent = device.name || "My Device";
    if (elements.receiverDeviceName) elements.receiverDeviceName.textContent = device.name;
    if (elements.receiverLocalIp) elements.receiverLocalIp.textContent = `${localIp}:${port}`;
    if (elements.qrLocalIpText) elements.qrLocalIpText.textContent = networkUrl;

    // Update Connection Diagnostics Panel
    const diagIpDesc = document.getElementById('diag-ip-desc');
    const diagServerDesc = document.getElementById('diag-server-desc');
    const diagQrDesc = document.getElementById('diag-qr-desc');
    const diagMetaIp = document.getElementById('diag-meta-ip');
    const diagMetaPort = document.getElementById('diag-meta-port');
    const diagMetaUrl = document.getElementById('diag-meta-url');

    if (diagIpDesc) diagIpDesc.textContent = localIp;
    if (diagServerDesc) diagServerDesc.textContent = `Running on 0.0.0.0:${port}`;
    if (diagQrDesc) diagQrDesc.textContent = networkUrl;
    if (diagMetaIp) diagMetaIp.textContent = localIp;
    if (diagMetaPort) diagMetaPort.textContent = port;
    if (diagMetaUrl) diagMetaUrl.textContent = networkUrl;

    // Mobile Banner check
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 640;
    const mobileBanner = document.getElementById('mobile-connected-banner');
    const mobileHostInfo = document.getElementById('mobile-host-info');
    if (mobileBanner && isMobile) {
      mobileBanner.style.display = 'flex';
      if (mobileHostInfo) mobileHostInfo.textContent = `Host: ${network.hostname || 'ShareBox PC'} (${localIp}:${port})`;
    }

    const selfMeshLabel = document.getElementById('mesh-self-label');
    if (selfMeshLabel) selfMeshLabel.textContent = `${device.name} (You)`;

    updatePhonePairingStatus();
  }

  // --- Update Phone Connection Status across UI ---
  function updatePhonePairingStatus(peers) {
    const otherPeers = peers || window.transferService.getAvailablePeers();
    const phonePeer = otherPeers.find(p => p.type === 'smartphone' || p.type === 'tablet' || /phone|android|iphone|ios|mobile/i.test(p.name));
    const anyOtherPeer = otherPeers[0];

    const connectedPeer = phonePeer || anyOtherPeer;

    const diagPhoneIcon = document.getElementById('diag-phone-icon');
    const diagPhoneTitle = document.getElementById('diag-phone-title');
    const diagPhoneDesc = document.getElementById('diag-phone-desc');
    const diagStatusBadge = document.getElementById('diag-status-badge');
    const diagOverallStatus = document.getElementById('diag-overall-status');
    const modalPairingStatus = document.getElementById('modal-pairing-status');
    const modalPairingText = document.getElementById('modal-pairing-text');
    const meshPeerLabel = document.getElementById('mesh-peer-label');

    if (connectedPeer) {
      if (diagPhoneIcon) diagPhoneIcon.textContent = '🟢';
      if (diagPhoneTitle) diagPhoneTitle.textContent = 'Phone Connected';
      if (diagPhoneDesc) diagPhoneDesc.textContent = `${connectedPeer.name} (${connectedPeer.ip})`;
      if (diagStatusBadge) diagStatusBadge.textContent = `Connected: ${connectedPeer.name}`;
      if (diagOverallStatus) diagOverallStatus.classList.remove('status-waiting');

      if (modalPairingStatus) modalPairingStatus.classList.add('connected');
      if (modalPairingText) modalPairingText.textContent = `🟢 Connected: ${connectedPeer.name} (${connectedPeer.ip})`;
      if (meshPeerLabel) meshPeerLabel.textContent = connectedPeer.name;
    } else {
      if (diagPhoneIcon) diagPhoneIcon.textContent = '🟡';
      if (diagPhoneTitle) diagPhoneTitle.textContent = 'Phone Connection';
      if (diagPhoneDesc) diagPhoneDesc.textContent = 'Waiting for phone to scan QR...';
      if (diagStatusBadge) diagStatusBadge.textContent = 'Server Online • Ready to Pair';
      if (diagOverallStatus) diagOverallStatus.classList.add('status-waiting');

      if (modalPairingStatus) modalPairingStatus.classList.remove('connected');
      if (modalPairingText) modalPairingText.textContent = 'Waiting for phone to scan...';
      if (meshPeerLabel) meshPeerLabel.textContent = 'Waiting for phone...';
    }
  }

  // --- Navigation & Routing ---
  function switchTab(tabId) {
    state.currentTab = tabId;

    // Update nav links
    elements.navLinks.forEach(link => {
      if (link.dataset.tab === tabId) {
        link.classList.add('active');
      } else {
        link.classList.remove('active');
      }
    });

    // Update views
    elements.viewSections.forEach(section => {
      if (section.id === `view-${tabId}`) {
        section.classList.add('active');
      } else {
        section.classList.remove('active');
      }
    });

    // Close mobile nav drawer if open
    if (elements.navMenu) elements.navMenu.classList.remove('mobile-open');

    // Tab-specific refreshes
    if (tabId === 'devices') renderDevices();
    if (tabId === 'history') renderHistory();
    if (tabId === 'home') renderStats();
    if (tabId === 'send') renderPeerPicker();

    window.scrollTo({ top: 0, behavior: 'smooth' });
    UI.refreshIcons();
  }

  // --- Stats Rendering ---
  function renderStats() {
    const stats = window.transferService.getStats();
    if (elements.statSent) elements.statSent.textContent = stats.filesSent;
    if (elements.statReceived) elements.statReceived.textContent = stats.filesReceived;
    if (elements.statData) elements.statData.textContent = UI.formatBytes(stats.totalBytesTransferred);
    if (elements.statDevices) elements.statDevices.textContent = stats.activeDevices;
  }

  // --- Devices Section ---
  async function renderDevices() {
    if (!elements.devicesGrid) return;

    if (state.isDevicesEmptyStateDemo) {
      elements.devicesGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">
            <i data-lucide="wifi-off"></i>
          </div>
          <h3 class="empty-state-title">No devices found</h3>
          <p class="empty-state-desc">Connect another phone, laptop, or desktop to the same campus Wi-Fi or hotspot and try again.</p>
          <button class="btn btn-secondary btn-sm" id="btn-empty-refresh">
            <i data-lucide="refresh-cw"></i> Refresh Discovery
          </button>
        </div>
      `;
      document.getElementById('btn-empty-refresh')?.addEventListener('click', () => {
        state.isDevicesEmptyStateDemo = false;
        renderDevices();
      });
      UI.refreshIcons();
      return;
    }

    const peers = await window.transferService.discoverDevices();
    
    if (peers.length === 0) {
      const emptyHtml = `
        <div class="empty-state" style="grid-column: 1 / -1; padding: 2.5rem 1.5rem;">
          <div class="empty-state-icon" style="background: rgba(16, 185, 129, 0.1); color: var(--accent-emerald);">
            <i data-lucide="radar"></i>
          </div>
          <h3 class="empty-state-title">Scanning Campus Wi-Fi Network...</h3>
          <p class="empty-state-desc" style="max-width: 460px; margin: 0.5rem auto 1.25rem;">
            You are ready to receive files. To send files to another device, connect it to the same Wi-Fi / hotspot and open ShareBox!
          </p>
          <div style="display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap;">
            <button class="btn btn-primary btn-sm" id="btn-empty-qr">
              <i data-lucide="qr-code"></i> Show QR Code
            </button>
            <button class="btn btn-secondary btn-sm" id="btn-empty-refresh-scan">
              <i data-lucide="refresh-cw"></i> Scan Again
            </button>
          </div>
        </div>
      `;
      elements.devicesGrid.innerHTML = emptyHtml;
      const fullGrid = document.getElementById('full-devices-grid');
      if (fullGrid) fullGrid.innerHTML = emptyHtml;

      document.getElementById('btn-empty-qr')?.addEventListener('click', openQrModal);
      document.getElementById('btn-empty-refresh-scan')?.addEventListener('click', () => renderDevices());
      UI.refreshIcons();
      return;
    }

    let html = '';
    peers.forEach(peer => {
      html += `
        <div class="device-card">
          <div class="device-card-header">
            <div class="device-avatar-wrap">${peer.avatar || '💻'}</div>
            <span class="device-badge-online"><span class="dot"></span> Online</span>
          </div>
          <h4 class="device-name">${peer.name}</h4>
          <div class="device-meta">
            <span>${peer.os || 'Campus Peer'}</span>
            <span>•</span>
            <span class="mono">${peer.ip}</span>
          </div>
          <div class="device-card-footer">
            <span class="device-ip mono">Signal: ${peer.signal || 95}%</span>
            <button class="btn btn-primary btn-sm btn-quick-send-peer" data-peer-id="${peer.id}">
              <i data-lucide="send"></i> Send
            </button>
          </div>
        </div>
      `;
    });

    elements.devicesGrid.innerHTML = html;
    const fullGrid = document.getElementById('full-devices-grid');
    if (fullGrid) fullGrid.innerHTML = html;

    // Attach click events for quick send
    document.querySelectorAll('.btn-quick-send-peer').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const peerId = e.currentTarget.dataset.peerId;
        state.selectedPeerId = peerId;
        switchTab('send');
        renderPeerPicker();
        UI.showToast(`Selected recipient: ${window.transferService.getPeerById(peerId)?.name}`, 'info');
      });
    });

    UI.refreshIcons();
  }

  // --- Staged Files & Dropzone Handling ---
  function handleFileSelect(files) {
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      // Prevent duplicates by filename and size
      const exists = state.stagedFiles.some(f => f.name === file.name && f.size === file.size);
      if (!exists) {
        state.stagedFiles.push(file);
      }
    }

    renderStagedFiles();
    UI.showToast(`Added ${files.length} file(s) to transfer queue`, 'success');
  }

  function addSampleFiles(showToastNotice = true) {
    const mockFiles = [
      new File(["Sample Campus Notes: Module 3"], "Operating_Systems_Lecture_Notes.txt", { type: "text/plain" }),
      new File(["Campus Code Zip Archive Payload"], "Hackathon_Project_Code.zip", { type: "application/zip" })
    ];

    mockFiles.forEach(mf => {
      const exists = state.stagedFiles.some(f => f.name === mf.name);
      if (!exists) state.stagedFiles.push(mf);
    });

    renderStagedFiles();
    if (showToastNotice) {
      UI.showToast('Added sample files for testing', 'info');
    }
  }

  function renderStagedFiles() {
    if (!elements.stagedFilesList) return;

    if (state.stagedFiles.length === 0) {
      elements.stagedFilesSection.style.display = 'none';
      return;
    }

    elements.stagedFilesSection.style.display = 'block';
    elements.stagedFilesCount.textContent = `${state.stagedFiles.length} file${state.stagedFiles.length > 1 ? 's' : ''}`;

    const totalBytes = state.stagedFiles.reduce((acc, f) => acc + (f.size || 0), 0);
    elements.stagedTotalSize.textContent = `Total: ${UI.formatBytes(totalBytes)}`;

    let html = '';
    state.stagedFiles.forEach((file, index) => {
      const iconInfo = UI.getFileIconInfo(file.name, file.type);
      html += `
        <div class="file-card">
          <div class="file-info-group">
            <div class="file-icon-box ${iconInfo.bg} ${iconInfo.color}">
              <i data-lucide="${iconInfo.icon}"></i>
            </div>
            <div class="file-meta-texts">
              <div class="file-name-text" title="${file.name}">${file.name}</div>
              <div class="file-sub-text">
                <span>${UI.formatBytes(file.size)}</span>
                <span>•</span>
                <span>${iconInfo.label}</span>
              </div>
            </div>
          </div>
          <div class="file-action-group">
            <span class="status-badge-pill badge-ready">Ready to send</span>
            <button class="btn-file-remove" data-index="${index}" title="Remove file">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </div>
      `;
    });

    elements.stagedFilesList.innerHTML = html;

    // Attach remove event
    elements.stagedFilesList.querySelectorAll('.btn-file-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.index, 10);
        state.stagedFiles.splice(idx, 1);
        renderStagedFiles();
      });
    });

    UI.refreshIcons();
  }

  // --- Peer Picker Grid for Send Tab ---
  function renderPeerPicker() {
    if (!elements.peerPickerGrid) return;
    const peers = window.transferService.peers;

    if (peers.length === 0) {
      elements.peerPickerGrid.innerHTML = `
        <div style="grid-column: 1 / -1; padding: 1.5rem; background: var(--bg-card-glass); border: 1px dashed var(--border-subtle); border-radius: var(--radius-md); text-align: center; color: var(--text-secondary);">
          <div style="font-size: 1.5rem; margin-bottom: 0.35rem;">📡</div>
          <div style="font-weight: 700; color: var(--text-primary);">No other campus devices online yet</div>
          <div style="font-size: 0.82rem; margin: 0.25rem 0 0.75rem;">Open ShareBox on another phone or PC connected to this Wi-Fi.</div>
          <button class="btn btn-secondary btn-sm" id="picker-open-qr-btn">
            <i data-lucide="qr-code"></i> Show QR to Connect
          </button>
        </div>
      `;
      document.getElementById('picker-open-qr-btn')?.addEventListener('click', openQrModal);
      UI.refreshIcons();
      return;
    }

    if (!state.selectedPeerId || !peers.some(p => p.id === state.selectedPeerId)) {
      state.selectedPeerId = peers[0].id;
    }

    let html = '';
    peers.forEach(peer => {
      const isSelected = peer.id === state.selectedPeerId;
      html += `
        <div class="peer-pick-card ${isSelected ? 'selected' : ''}" data-peer-id="${peer.id}">
          <div class="device-avatar-wrap" style="width:36px;height:36px;font-size:1.1rem;">${peer.avatar || '📱'}</div>
          <div>
            <div style="font-size:0.9rem;font-weight:700;">${peer.name}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);font-family:var(--font-mono);">${peer.ip}</div>
          </div>
        </div>
      `;
    });

    elements.peerPickerGrid.innerHTML = html;

    elements.peerPickerGrid.querySelectorAll('.peer-pick-card').forEach(card => {
      card.addEventListener('click', (e) => {
        state.selectedPeerId = e.currentTarget.dataset.peerId;
        renderPeerPicker();
      });
    });
  }

  // --- Transfer Execution Flow ---
  async function initiateTransfer() {
    if (state.stagedFiles.length === 0) {
      UI.showToast('Please add at least one file to send.', 'warning');
      return;
    }

    if (!state.selectedPeerId) {
      UI.showToast('Please select a destination device from Nearby Devices.', 'warning');
      return;
    }

    try {
      const transfer = await window.transferService.startTransfer({
        targetPeerId: state.selectedPeerId,
        files: [...state.stagedFiles]
      });

      showTransferProgressView(transfer);
      UI.showToast(`Transfer request sent to ${transfer.targetPeer.name}. Waiting for approval...`, 'info');
    } catch (err) {
      UI.showToast(err.message, 'error');
    }
  }

  function showTransferProgressView(transfer) {
    if (!elements.transferProgressView) return;

    elements.transferProgressView.style.display = 'block';
    elements.transferSuccessCard.style.display = 'none';
    const peerName = transfer.targetPeer?.name || 'Peer Device';
    const peerIp = transfer.targetPeer?.ip || '127.0.0.1';
    elements.txTargetLabel.innerHTML = `<i data-lucide="wifi"></i> ${transfer.direction === 'sent' ? 'Sending to' : 'Receiving from'} <strong>${peerName}</strong> (${peerIp})`;
    elements.txFileTitle.textContent = transfer.files?.[0]?.name || 'Files';
    elements.txProgressBar.style.width = '0%';
    elements.txProgressPercent.textContent = '0%';
    elements.txTransferredBytes.textContent = `0 B / ${UI.formatBytes(transfer.totalBytes)}`;
    elements.txSpeed.textContent = 'Estimating...';
    elements.txRemainingTime.textContent = 'Preparing...';

    elements.transferProgressView.scrollIntoView({ behavior: 'smooth', block: 'center' });
    UI.refreshIcons();
  }

  // --- History View Rendering ---
  function renderHistory(filter = 'all', query = '') {
    if (!elements.historyList) return;

    const items = window.transferService.getTransferHistory(filter, query);

    if (items.length === 0) {
      elements.historyList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i data-lucide="inbox"></i></div>
          <h3 class="empty-state-title">No transfers yet</h3>
          <p class="empty-state-desc">Files you send or receive locally will appear in your transfer log.</p>
        </div>
      `;
      UI.refreshIcons();
      return;
    }

    let html = '';
    items.forEach(item => {
      const isSent = item.direction === 'sent';
      const iconInfo = UI.getFileIconInfo(item.fileName, item.fileType);
      
      let badgeClass = 'badge-completed';
      let statusLabel = 'Completed';
      if (item.status === 'failed') {
        badgeClass = 'badge-failed';
        statusLabel = 'Failed';
      } else if (item.status === 'cancelled') {
        badgeClass = 'badge-failed';
        statusLabel = 'Cancelled';
      }

      html += `
        <div class="history-item">
          <div class="history-direction-icon ${isSent ? 'direction-sent' : 'direction-received'}">
            <i data-lucide="${isSent ? 'arrow-up-right' : 'arrow-down-left'}"></i>
          </div>
          <div>
            <div class="history-file-title" title="${item.fileName}">${item.fileName}</div>
            <div class="history-peer-name">${isSent ? 'Sent to' : 'Received from'} ${item.peerName} (<span class="mono">${item.peerIp}</span>)</div>
          </div>
          <div style="font-size:0.8rem;color:var(--text-muted);">${UI.formatRelativeTime(item.timestamp)}</div>
          <div class="mono" style="font-weight:600;">${UI.formatBytes(item.fileSize)}</div>
          <div><span class="status-badge-pill ${badgeClass}">${statusLabel}</span></div>
          <div style="font-size:0.8rem;color:var(--text-muted);" class="mono">${item.transferSpeedMBps ? `${item.transferSpeedMBps} MB/s` : '--'}</div>
        </div>
      `;
    });

    elements.historyList.innerHTML = html;
    UI.refreshIcons();
  }

  // --- Settings View ---
  function populateSettings() {
    const settings = window.transferService.getSettings();
    if (elements.settingDeviceName) elements.settingDeviceName.value = settings.deviceName;
    if (elements.settingDeviceType) elements.settingDeviceType.value = settings.deviceType;
    if (elements.settingVisibility) elements.settingVisibility.checked = settings.networkVisibility;
    if (elements.settingAutoAccept) elements.settingAutoAccept.checked = settings.autoAccept;
    if (elements.settingDownloadLocation) elements.settingDownloadLocation.value = settings.downloadLocation;
    if (elements.settingMaxSize) elements.settingMaxSize.value = settings.maxTransferSizeMB;
  }

  function handleSaveSettings(e) {
    e.preventDefault();
    const updated = {
      deviceName: elements.settingDeviceName.value.trim() || "My Device",
      deviceType: elements.settingDeviceType.value,
      networkVisibility: elements.settingVisibility.checked,
      autoAccept: elements.settingAutoAccept.checked,
      downloadLocation: elements.settingDownloadLocation.value.trim(),
      maxTransferSizeMB: parseInt(elements.settingMaxSize.value, 10) || 2048
    };

    window.transferService.saveSettings(updated);
    renderHeaderInfo();
    UI.showToast('Device and transfer settings saved locally!', 'success');
  }

  // --- QR Connection Modal ---
  function openQrModal() {
    const network = window.transferService.networkInfo || {};
    const device = window.transferService.getLocalDeviceInfo();
    const localIp = network.local_ip || device.ip || '127.0.0.1';
    const port = network.port || device.port || 8000;
    const networkUrl = network.network_url || `http://${localIp}:${port}`;

    UI.drawQRCode('qr-canvas', networkUrl);
    if (elements.qrLocalIpText) elements.qrLocalIpText.textContent = networkUrl;
    updatePhonePairingStatus();
    UI.openModal('qr-modal');
  }

  // --- Copy Connection URL helper ---
  function copyConnectionUrl() {
    const network = window.transferService.networkInfo || {};
    const device = window.transferService.getLocalDeviceInfo();
    const localIp = network.local_ip || device.ip || '127.0.0.1';
    const port = network.port || device.port || 8000;
    const addr = network.network_url || `http://${localIp}:${port}`;
    
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(addr).then(() => {
        UI.showToast('Connection URL copied to clipboard!', 'success');
      }).catch(() => {
        prompt('Copy this connection URL:', addr);
      });
    } else {
      prompt('Copy this connection URL:', addr);
    }
  }

  // --- Event Listeners Setup ---
  function bindEvents() {
    // Nav Tab Switching
    elements.navLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const tab = e.currentTarget.dataset.tab;
        switchTab(tab);
      });
    });

    // Theme toggle
    elements.themeToggleBtn?.addEventListener('click', toggleTheme);

    // Mobile Hamburger
    elements.mobileMenuBtn?.addEventListener('click', () => {
      elements.navMenu.classList.toggle('mobile-open');
    });

    // Hero buttons
    elements.heroSendBtn?.addEventListener('click', () => switchTab('send'));
    elements.heroReceiveBtn?.addEventListener('click', () => switchTab('receive'));

    // Quick Action cards
    elements.qaSendCard?.addEventListener('click', () => switchTab('send'));
    elements.qaReceiveCard?.addEventListener('click', () => switchTab('receive'));
    elements.qaConnectCard?.addEventListener('click', openQrModal);

    // Refresh devices
    const handleRefresh = async (btn) => {
      if (btn) btn.classList.add('loading');
      UI.showToast('Scanning local Wi-Fi subnet for peers...', 'info');
      state.isDevicesEmptyStateDemo = false;
      await renderDevices();
      renderPeerPicker();
      if (btn) btn.classList.remove('loading');
      UI.showToast('Peer scan complete.', 'success');
    };

    elements.refreshDevicesBtn?.addEventListener('click', (e) => handleRefresh(e.currentTarget));
    document.getElementById('full-refresh-devices-btn')?.addEventListener('click', (e) => handleRefresh(e.currentTarget));

    // Dropzone Drag-and-Drop & Browse
    if (elements.dropzone) {
      elements.dropzone.addEventListener('click', () => elements.fileInput?.click());
      
      ['dragenter', 'dragover'].forEach(eventName => {
        elements.dropzone.addEventListener(eventName, (e) => {
          e.preventDefault();
          elements.dropzone.classList.add('drag-active');
        });
      });

      ['dragleave', 'drop'].forEach(eventName => {
        elements.dropzone.addEventListener(eventName, (e) => {
          e.preventDefault();
          elements.dropzone.classList.remove('drag-active');
        });
      });

      elements.dropzone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        if (dt && dt.files) {
          handleFileSelect(dt.files);
        }
      });
    }

    elements.fileInput?.addEventListener('change', (e) => {
      handleFileSelect(e.target.files);
      e.target.value = ''; // Reset
    });

    elements.addSampleFilesBtn?.addEventListener('click', () => addSampleFiles(true));
    elements.clearStagedFilesBtn?.addEventListener('click', () => {
      state.stagedFiles = [];
      renderStagedFiles();
      UI.showToast('Cleared all staged files.', 'info');
    });

    elements.startTransferBtn?.addEventListener('click', initiateTransfer);

    // Active Transfer Controls
    elements.txPauseBtn?.addEventListener('click', () => {
      if (window.transferService.activeTransfer?.isPaused) {
        window.transferService.resumeTransfer();
        elements.txPauseBtn.innerHTML = '<i data-lucide="pause"></i> Pause';
      } else {
        window.transferService.pauseTransfer();
        elements.txPauseBtn.innerHTML = '<i data-lucide="play"></i> Resume';
      }
      UI.refreshIcons();
    });

    elements.txCancelBtn?.addEventListener('click', () => {
      window.transferService.cancelTransfer();
      elements.transferProgressView.style.display = 'none';
      UI.showToast('Transfer cancelled.', 'warning');
    });

    elements.txSendMoreBtn?.addEventListener('click', () => {
      elements.transferProgressView.style.display = 'none';
      switchTab('send');
    });

    elements.txViewHistoryBtn?.addEventListener('click', () => {
      elements.transferProgressView.style.display = 'none';
      switchTab('history');
    });

    // Incoming Request Modal Actions
    elements.incomingAcceptBtn?.addEventListener('click', () => {
      UI.closeModal('incoming-modal');
      if (state.incomingRequest) {
        window.transferService.acceptIncomingTransfer(state.incomingRequest);
        showTransferProgressView({
          ...window.transferService.activeTransfer,
          targetPeer: state.incomingRequest.senderPeer || state.incomingRequest.sender
        });
        UI.showToast(`Accepted transfer. Receiving file...`, 'success');
      }
    });

    elements.incomingRejectBtn?.addEventListener('click', () => {
      UI.closeModal('incoming-modal');
      if (state.incomingRequest) {
        window.transferService.rejectIncomingTransfer(state.incomingRequest);
        UI.showToast('Incoming transfer declined.', 'info');
      }
    });

    // QR Modal Controls & Diagnostics Copy Buttons
    elements.qrConnectBtn?.addEventListener('click', openQrModal);
    document.getElementById('receive-show-qr-btn')?.addEventListener('click', openQrModal);
    elements.qrCloseBtn?.addEventListener('click', () => UI.closeModal('qr-modal'));
    elements.copyQrAddressBtn?.addEventListener('click', copyConnectionUrl);
    document.getElementById('diag-copy-url-btn')?.addEventListener('click', copyConnectionUrl);
    document.getElementById('test-qr-link-btn')?.addEventListener('click', () => {
      const network = window.transferService.networkInfo || {};
      const url = network.network_url || `http://localhost:8000`;
      window.open(url, '_blank');
    });

    // History Filters & Search
    elements.historyFilterPills.forEach(pill => {
      pill.addEventListener('click', (e) => {
        elements.historyFilterPills.forEach(p => p.classList.remove('active'));
        e.currentTarget.classList.add('active');
        const filter = e.currentTarget.dataset.filter;
        renderHistory(filter, elements.historySearchInput?.value || '');
      });
    });

    elements.historySearchInput?.addEventListener('input', (e) => {
      const activeFilter = document.querySelector('.history-filter-pill.active')?.dataset.filter || 'all';
      renderHistory(activeFilter, e.target.value);
    });

    elements.clearHistoryBtn?.addEventListener('click', () => {
      if (confirm('Clear all transfer history records?')) {
        window.transferService.clearHistory();
        renderHistory();
        renderStats();
        UI.showToast('Transfer history cleared.', 'info');
      }
    });

    // Settings Form
    elements.settingsForm?.addEventListener('submit', handleSaveSettings);

    // ==========================================
    // Real-Time Transfer Service Event Bindings
    // ==========================================

    window.transferService.on('incomingTransferRequested', (req) => {
      state.incomingRequest = req;
      const sender = req.senderPeer || req.sender || { name: 'Campus Peer', ip: '127.0.0.1' };
      if (elements.incomingSenderName) elements.incomingSenderName.textContent = sender.name;
      if (elements.incomingSenderIp) elements.incomingSenderIp.textContent = sender.ip;
      
      const filesList = req.files || [];
      const fileNames = filesList.map(f => f.name).join(', ');
      if (elements.incomingFilesCount) elements.incomingFilesCount.textContent = `${filesList.length} file${filesList.length > 1 ? 's' : ''} (${fileNames || 'File'})`;
      if (elements.incomingTotalSize) elements.incomingTotalSize.textContent = UI.formatBytes(req.totalSize || req.total_size);

      UI.openModal('incoming-modal');
      UI.showToast(`Incoming transfer from ${sender.name}`, 'info');
    });

    window.transferService.on('peerListUpdated', (peers) => {
      renderDevices();
      renderPeerPicker();
      renderStats();
    });

    window.transferService.on('networkInfoUpdated', (net) => {
      renderHeaderInfo();
    });

    window.transferService.on('localDeviceUpdated', () => {
      renderHeaderInfo();
    });

    window.transferService.on('transferProgress', (tx) => {
      if (!elements.transferProgressView) return;
      elements.txProgressBar.style.width = `${tx.progressPercent}%`;
      elements.txProgressPercent.textContent = `${tx.progressPercent}%`;
      elements.txTransferredBytes.textContent = `${UI.formatBytes(tx.transferredBytes)} / ${UI.formatBytes(tx.totalBytes)}`;
      elements.txSpeed.textContent = UI.formatSpeed(tx.speedMBps);
      elements.txRemainingTime.textContent = tx.timeRemainingSec > 0 ? `~${tx.timeRemainingSec}s remaining` : 'Completing...';

      if (tx.files && tx.files[tx.currentFileIndex]) {
        elements.txFileTitle.textContent = tx.files[tx.currentFileIndex].name;
      }
    });

    window.transferService.on('transferCompleted', (tx) => {
      elements.transferProgressView.style.display = 'block';
      elements.transferSuccessCard.style.display = 'block';
      elements.txSuccessTarget.textContent = `${tx.targetPeer?.name || 'Device'} (${tx.targetPeer?.ip || '192.168.1.x'})`;
      elements.txSuccessSize.textContent = `${UI.formatBytes(tx.totalBytes)} transferred successfully in ${tx.durationSeconds}s`;

      renderStats();
      renderHistory();
      UI.showToast('Transfer completed successfully!', 'success');
      UI.refreshIcons();
    });

    window.transferService.on('transferFailed', (tx) => {
      UI.showToast(tx.reason || 'Transfer failed.', 'error');
    });

    window.transferService.on('transferCancelled', () => {
      if (elements.transferProgressView) elements.transferProgressView.style.display = 'none';
      UI.showToast('Transfer cancelled.', 'warning');
    });

    window.transferService.on('transferPaused', () => {
      UI.showToast('Transfer paused.', 'info');
    });

    window.transferService.on('transferResumed', () => {
      UI.showToast('Transfer resumed.', 'info');
    });

    window.transferService.on('historyUpdated', () => {
      renderStats();
    });
  }

  // Launch!
  initApp();
});
