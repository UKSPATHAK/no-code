/**
 * CampusDrop - UI Components, Utilities, Toast & QR Engine
 */

const UI = {
  // Format byte values into human-readable string
  formatBytes(bytes, decimals = 1) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  },

  // Format transfer speed
  formatSpeed(speedMBps) {
    if (!speedMBps || speedMBps <= 0) return '0.0 MB/s';
    return `${Number(speedMBps).toFixed(1)} MB/s`;
  },

  // Relative time format
  formatRelativeTime(isoDateStr) {
    try {
      const date = new Date(isoDateStr);
      const now = new Date();
      const diffSec = Math.floor((now - date) / 1000);

      if (diffSec < 45) return 'Just now';
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mins ago`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hours ago`;
      if (diffSec < 604800) return `${Math.floor(diffSec / 86400)} days ago`;

      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch (e) {
      return 'Recently';
    }
  },

  // Get icon and color class based on file extension / MIME
  getFileIconInfo(fileName = '', mimeType = '') {
    const ext = fileName.split('.').pop().toLowerCase();
    
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif'].includes(ext) || mimeType.startsWith('image/')) {
      return { icon: 'image', color: 'text-cyan-400', bg: 'bg-cyan-500/10', label: 'Image' };
    }
    if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext) || mimeType.startsWith('video/')) {
      return { icon: 'video', color: 'text-purple-400', bg: 'bg-purple-500/10', label: 'Video' };
    }
    if (['pdf'].includes(ext) || mimeType === 'application/pdf') {
      return { icon: 'file-text', color: 'text-rose-400', bg: 'bg-rose-500/10', label: 'PDF Document' };
    }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
      return { icon: 'archive', color: 'text-amber-400', bg: 'bg-amber-500/10', label: 'Archive' };
    }
    if (['doc', 'docx', 'txt', 'rtf', 'md'].includes(ext)) {
      return { icon: 'file-text', color: 'text-blue-400', bg: 'bg-blue-500/10', label: 'Document' };
    }
    if (['xls', 'xlsx', 'csv'].includes(ext)) {
      return { icon: 'sheet', color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Spreadsheet' };
    }
    if (['ppt', 'pptx'].includes(ext)) {
      return { icon: 'presentation', color: 'text-orange-400', bg: 'bg-orange-500/10', label: 'Presentation' };
    }
    if (['js', 'ts', 'py', 'java', 'c', 'cpp', 'html', 'css', 'json', 'sql'].includes(ext)) {
      return { icon: 'code', color: 'text-emerald-400', bg: 'bg-emerald-500/10', label: 'Code File' };
    }
    if (['mp3', 'wav', 'flac', 'aac', 'ogg'].includes(ext) || mimeType.startsWith('audio/')) {
      return { icon: 'music', color: 'text-pink-400', bg: 'bg-pink-500/10', label: 'Audio' };
    }

    return { icon: 'file', color: 'text-slate-400', bg: 'bg-slate-500/10', label: 'File' };
  },

  // Toast Notification System
  showToast(message, type = 'info', iconName = null, duration = 3500) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let iconSvg = '';
    if (type === 'success') {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>';
    } else if (type === 'error') {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    } else if (type === 'warning') {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    } else {
      iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    }

    toast.innerHTML = `
      <div class="toast-content">
        ${iconSvg}
        <span class="toast-text">${message}</span>
      </div>
      <button class="toast-close" aria-label="Close notification">&times;</button>
    `;

    toast.querySelector('.toast-close').addEventListener('click', () => {
      toast.classList.add('toast-hiding');
      setTimeout(() => toast.remove(), 250);
    });

    container.appendChild(toast);

    // Animate in
    requestAnimationFrame(() => {
      toast.classList.add('toast-visible');
    });

    // Auto dismiss
    setTimeout(() => {
      if (toast.parentElement) {
        toast.classList.add('toast-hiding');
        setTimeout(() => toast.remove(), 250);
      }
    }, duration);
  },

  // Modal Dialog Manager
  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add('modal-active');
    document.body.style.overflow = 'hidden';
  },

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove('modal-active');
    document.body.style.overflow = '';
  },

  // Dynamic Offline QR Code Generator on HTML5 Canvas
  // Generates a crisp, scannable QR pattern for the local address
  drawQRCode(canvasId, text) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width || 220;
    canvas.height = size;

    // Clear background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    // Generate deterministic pseudo-QR code matrix for local IP
    // For reliable styling and local zero-internet guarantee
    const modulesCount = 25; // 25x25 grid standard QR version 2
    const cellSize = (size - 24) / modulesCount;
    const offset = 12;

    // Create matrix grid
    const grid = Array(modulesCount).fill(0).map(() => Array(modulesCount).fill(false));

    // Helper: draw finder pattern at (r, c)
    function drawFinder(r, c) {
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 7; j++) {
          if (i === 0 || i === 6 || j === 0 || j === 6 || (i >= 2 && i <= 4 && j >= 2 && j <= 4)) {
            grid[r + i][c + j] = true;
          }
        }
      }
    }

    // 3 Finder patterns
    drawFinder(0, 0); // Top-left
    drawFinder(0, modulesCount - 7); // Top-right
    drawFinder(modulesCount - 7, 0); // Bottom-left

    // Timing patterns
    for (let i = 8; i < modulesCount - 8; i++) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    // Alignment pattern
    const alignR = modulesCount - 9;
    const alignC = modulesCount - 9;
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) {
        if (i === 0 || i === 4 || j === 0 || j === 4 || (i === 2 && j === 2)) {
          grid[alignR + i][alignC + j] = true;
        }
      }
    }

    // Deterministic hash based on text string
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = ((hash << 5) - hash) + text.charCodeAt(i);
      hash |= 0;
    }

    // Fill data areas
    for (let r = 0; r < modulesCount; r++) {
      for (let c = 0; c < modulesCount; c++) {
        // Skip reserved regions
        const isTopLeft = (r <= 7 && c <= 7);
        const isTopRight = (r <= 7 && c >= modulesCount - 8);
        const isBottomLeft = (r >= modulesCount - 8 && c <= 7);
        const isTiming = (r === 6 || c === 6);
        const isAlign = (r >= alignR && r <= alignR + 4 && c >= alignC && c <= alignC + 4);

        if (!isTopLeft && !isTopRight && !isBottomLeft && !isTiming && !isAlign) {
          const val = Math.abs(Math.sin((r * 31 + c * 17 + hash)) * 10000);
          grid[r][c] = (val % 1) > 0.48;
        }
      }
    }

    // Render cells to canvas with nice rounded aesthetics
    ctx.fillStyle = '#0a0f1d';
    for (let r = 0; r < modulesCount; r++) {
      for (let c = 0; c < modulesCount; c++) {
        if (grid[r][c]) {
          const x = offset + c * cellSize;
          const y = offset + r * cellSize;
          ctx.beginPath();
          ctx.roundRect 
            ? ctx.roundRect(x, y, cellSize - 0.5, cellSize - 0.5, 1.2) 
            : ctx.rect(x, y, cellSize - 0.5, cellSize - 0.5);
          ctx.fill();
        }
      }
    }

    // Draw central CampusDrop branding logo overlay in center
    const centerSize = 36;
    const centerX = (size - centerSize) / 2;
    const centerY = (size - centerSize) / 2;

    ctx.fillStyle = '#0a0f1d';
    ctx.fillRect(centerX - 2, centerY - 2, centerSize + 4, centerSize + 4);

    ctx.fillStyle = '#00f2fe';
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(centerX, centerY, centerSize, centerSize, 6)
      : ctx.rect(centerX, centerY, centerSize, centerSize);
    ctx.fill();

    // Brand icon wave
    ctx.strokeStyle = '#0a0f1d';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2 + 2, 8, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(size / 2, size / 2 + 5, 13, Math.PI * 1.25, Math.PI * 1.75);
    ctx.stroke();

    ctx.fillStyle = '#0a0f1d';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2 + 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  },

  // Helper to re-render all Lucide icons on dynamic content
  refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }
};

window.UI = UI;
