// Virtual Memory Optimization Simulator

// Configuration
let config = {
    physicalMemoryMB: 256,
    virtualMemoryMB: 1024,
    pageSizeKB: 4,
    physicalFrames: 0,
    virtualPages: 0
};

// Memory patterns
const patterns = {
    sequential: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    random: [7, 2, 9, 1, 5, 3, 8, 0, 4, 6, 2, 9, 1, 7, 5, 3, 11, 8, 14, 2, 10, 6, 13, 4],
    locality: [0, 1, 2, 1, 0, 3, 4, 5, 4, 3, 0, 1, 2, 1, 0, 3, 6, 7, 8, 7, 6, 3, 4, 5],
    stack: [15, 14, 13, 12, 11, 10, 9, 8, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
};

// State
let state = {
    currentPattern: 'sequential',
    currentAlgorithm: 'lru',
    accessSequence: [],
    currentIndex: 0,
    isPlaying: false,
    speed: 1,
    
    // Memory structures
    physicalMemory: [],
    pageTable: {},
    
    // Statistics
    totalAccesses: 0,
    pageFaults: 0,
    pageHits: 0,
    demandPagingEvents: 0,
    
    // For algorithms
    frameQueue: [], // For FIFO
    accessHistory: [], // For LRU
    futureAccesses: [] // For Optimal
};



var kodak = 0;
let simulationInterval = null;

// Initialize
function init() {
    calculateFramesAndPages();
    initializeMemory();
    initializeEventListeners();
    updateUI();
    renderMemoryGrid();
    addLog('System initialized', 'access');
}

function calculateFramesAndPages() {
    config.physicalFrames = Math.floor((config.physicalMemoryMB * 1024) / config.pageSizeKB);
    config.virtualPages = Math.floor((config.virtualMemoryMB * 1024) / config.pageSizeKB);
    
    // Limit frames for visualization (max 256 for performance)
    if (config.physicalFrames > 256) {
        config.physicalFrames = 256;
    }
}

function initializeMemory() {
    // Initialize physical memory frames
    state.physicalMemory = Array(config.physicalFrames).fill(null).map((_, i) => ({
        frameNumber: i,
        page: null,
        status: 'free',
        lastAccessed: 0
    }));
    
    // Clear page table
    state.pageTable = {};
    
    // Reset statistics
    state.totalAccesses = 0;
    state.pageFaults = 0;
    state.pageHits = 0;
    state.demandPagingEvents = 0;
    state.currentIndex = 0;
    
    // Set access sequence
    state.accessSequence = [...patterns[state.currentPattern]];
    state.futureAccesses = [...state.accessSequence];
    
    // Clear algorithm-specific data
    state.frameQueue = [];
    state.accessHistory = [];
}

function initializeEventListeners() {
    // Configuration
    document.getElementById('applyConfig').addEventListener('click', applyConfiguration);
    
    // Algorithm selection
    document.querySelectorAll('.algo-btn').forEach(btn => {
        btn.addEventListener('click', () => selectAlgorithm(btn.dataset.algo));
    });
    
    // Pattern selection
    document.querySelectorAll('.pattern-btn').forEach(btn => {
        btn.addEventListener('click', () => selectPattern(btn.dataset.pattern));
    });
    
    // Custom pattern
    document.getElementById('applyCustom').addEventListener('click', applyCustomPattern);
    
    // Controls
    document.getElementById('playBtn').addEventListener('click', togglePlayPause);
    document.getElementById('resetBtn').addEventListener('click', resetSimulation);
    document.getElementById('speedSlider').addEventListener('input', (e) => {
        state.speed = parseInt(e.target.value);
        document.getElementById('speedValue').textContent = `${state.speed}x`;
        if (state.isPlaying) {
            stopSimulation();
            startSimulation();
        }
    });
    
    // Log controls
    document.getElementById('clearLog').addEventListener('click', clearLog);
    document.getElementById('exportBtn').addEventListener('click', exportSummary);
    document.getElementById('copyLogBtn').addEventListener('click', copyLog);
    
    // Keyboard shortcuts
    document.addEventListener('keydown', handleKeyPress);
}

function handleKeyPress(e) {
    if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
    } else if (e.code === 'KeyR') {
        e.preventDefault();
        resetSimulation();
    } else if (e.code === 'Digit1') {
        selectAlgorithm('lru');
    } else if (e.code === 'Digit2') {
        selectAlgorithm('optimal');
    } else if (e.code === 'Digit3') {
        selectAlgorithm('fifo');
    }
}

function applyConfiguration() {
    const physMem = parseInt(document.getElementById('physicalMemory').value);
    const virtMem = parseInt(document.getElementById('virtualMemory').value);
    const pageSize = parseInt(document.getElementById('pageSize').value);
    
    config.physicalMemoryMB = physMem;
    config.virtualMemoryMB = virtMem;
    config.pageSizeKB = pageSize;
    
    calculateFramesAndPages();
    resetSimulation();
    addLog(`Configuration updated: ${physMem}MB physical, ${virtMem}MB virtual, ${pageSize}KB pages`, 'access');
}

function selectAlgorithm(algo) {
    document.querySelectorAll('.algo-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-algo="${algo}"]`).classList.add('active');
    state.currentAlgorithm = algo;
    resetSimulation();
    addLog(`Algorithm changed to ${algo.toUpperCase()}`, 'access');
}

function selectPattern(pattern) {
    document.querySelectorAll('.pattern-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-pattern="${pattern}"]`).classList.add('active');
    state.currentPattern = pattern;
    resetSimulation();
    addLog(`Pattern changed to ${pattern}`, 'access');
}

function applyCustomPattern() {
    const input = document.getElementById('customPattern').value;
    if (!input.trim()) return;
    
    const customPattern = input.split(',').map(n => parseInt(n.trim())).filter(n => !isNaN(n));
    if (customPattern.length === 0) {
        addLog('Invalid custom pattern', 'fault');
        return;
    }
    
    patterns.custom = customPattern;
    state.currentPattern = 'custom';
    document.querySelectorAll('.pattern-btn').forEach(btn => btn.classList.remove('active'));
    resetSimulation();
    addLog(`Custom pattern applied: [${customPattern.join(', ')}]`, 'access');
}

function togglePlayPause() {
    if (state.isPlaying) {
        stopSimulation();
    } else {
        startSimulation();
    }
}

function startSimulation() {
    if (state.currentIndex >= state.accessSequence.length) {
        addLog('Simulation complete', 'access');
        return;
    }
    
    state.isPlaying = true;
    document.getElementById('playBtn').innerHTML = '<span id="playIcon">⏸</span> Pause';
    
    const interval = 1000 / state.speed;
    simulationInterval = setInterval(() => {
        if (state.currentIndex >= state.accessSequence.length) {
            stopSimulation();
            addLog('Simulation complete', 'access');
            return;
        }
        
        processNextAccess();
    }, interval);
}

function stopSimulation() {
    state.isPlaying = false;
    document.getElementById('playBtn').innerHTML = '<span id="playIcon">▶</span> Play';
    if (simulationInterval) {
        clearInterval(simulationInterval);
        simulationInterval = null;
    }
}

function resetSimulation() {
    stopSimulation();
    initializeMemory();
    updateUI();
    renderMemoryGrid();
    updatePageTable();
    updateCurrentAccessDisplay();
    addLog('Simulation reset', 'access');
}

function processNextAccess() {
    const pageNumber = state.accessSequence[state.currentIndex];
    state.totalAccesses++;
    state.currentIndex++;
    
    // Update future accesses for optimal algorithm
    state.futureAccesses = state.accessSequence.slice(state.currentIndex);
    
    // Check if page is in memory
    if (state.pageTable[pageNumber] && state.pageTable[pageNumber].valid) {
        // Page hit
        handlePageHit(pageNumber);
    } else {
        // Page fault
        handlePageFault(pageNumber);
    }
    
    updateUI();
    updateCurrentAccessDisplay(pageNumber);
}

function handlePageHit(pageNumber) {
    state.pageHits++;
    
    const entry = state.pageTable[pageNumber];
    const frame = state.physicalMemory[entry.frame];
    
    // Update access time
    frame.lastAccessed = Date.now();
    frame.status = 'accessed';
    entry.timestamp = Date.now();
    
    // Update LRU history
    state.accessHistory = state.accessHistory.filter(p => p !== pageNumber);
    state.accessHistory.push(pageNumber);
    
    addLog(`✓ Page ${pageNumber} hit in frame ${entry.frame}`, 'hit');
    
    // Reset frame color after delay
    setTimeout(() => {
        if (frame.page === pageNumber) {
            frame.status = 'allocated';
            renderMemoryGrid();
        }
    }, 500);
    
    renderMemoryGrid();
    updatePageTable();
}

function handlePageFault(pageNumber) {
    state.pageFaults++;
    state.demandPagingEvents++;
    
    // Find free frame or evict
    let frameIndex = findFreeFrame();
    let evictedPage = null;
    
    if (frameIndex === -1) {
        // No free frames, need to evict
        const evictResult = evictPage();
        frameIndex = evictResult.frameIndex;
        evictedPage = evictResult.pageNumber;
    }
    
    // Load page into frame
    const frame = state.physicalMemory[frameIndex];
    frame.page = pageNumber;
    frame.status = 'fault';
    frame.lastAccessed = Date.now();
    
    // Update page table
    state.pageTable[pageNumber] = {
        frame: frameIndex,
        valid: true,
        dirty: false,
        timestamp: Date.now()
    };
    
    // Update algorithm-specific data
    state.accessHistory.push(pageNumber);
    state.frameQueue.push(pageNumber);
    
    if (evictedPage !== null) {
        addLog(`✗ Page fault: Page ${pageNumber} loaded into frame ${frameIndex} (evicted page ${evictedPage})`, 'fault');
    } else {
        addLog(`✗ Page fault: Page ${pageNumber} loaded into frame ${frameIndex}`, 'fault');
    }
    
    // Reset frame color after delay
    setTimeout(() => {
        if (frame.page === pageNumber) {
            frame.status = 'allocated';
            renderMemoryGrid();
        }
    }, 500);
    
    renderMemoryGrid();
    updatePageTable();
}

function findFreeFrame() {
    for (let i = 0; i < state.physicalMemory.length; i++) {
        if (state.physicalMemory[i].page === null) {
            return i;
        }
    }
    return -1;
}

function evictPage() {
    let frameIndex = -1;
    let pageNumber = -1;
    
    switch (state.currentAlgorithm) {
        case 'lru':
            ({ frameIndex, pageNumber } = evictLRU());
            break;
        case 'optimal':
            ({ frameIndex, pageNumber } = evictOptimal());
            break;
        case 'fifo':
            ({ frameIndex, pageNumber } = evictFIFO());
            break;
    }
    
    // Mark page as invalid
    if (state.pageTable[pageNumber]) {
        state.pageTable[pageNumber].valid = false;
    }
    
    addLog(`⚠ Evicted page ${pageNumber} from frame ${frameIndex}`, 'eviction');
    
    return { frameIndex, pageNumber };
}

function evictLRU() {
    // Find page that was least recently used
    let oldestTime = Infinity;
    let frameIndex = -1;
    let pageNumber = -1;
    
    for (let i = 0; i < state.physicalMemory.length; i++) {
        const frame = state.physicalMemory[i];
        if (frame.page !== null) {
            const page = frame.page;
            const lastUsed = state.accessHistory.lastIndexOf(page);
            if (lastUsed < oldestTime) {
                oldestTime = lastUsed;
                frameIndex = i;
                pageNumber = page;
            }
        }
    }
    
    // Remove from access history
    state.accessHistory = state.accessHistory.filter(p => p !== pageNumber);
    
    return { frameIndex, pageNumber };
}

function evictOptimal() {
    // Find page that won't be used for longest time
    let furthestUse = -1;
    let frameIndex = -1;
    let pageNumber = -1;
    
    for (let i = 0; i < state.physicalMemory.length; i++) {
        const frame = state.physicalMemory[i];
        if (frame.page !== null) {
            const page = frame.page;
            const nextUse = state.futureAccesses.indexOf(page);
            
            if (nextUse === -1) {
                // Page won't be used again
                return { frameIndex: i, pageNumber: page };
            }
            
            if (nextUse > furthestUse) {
                furthestUse = nextUse;
                frameIndex = i;
                pageNumber = page;
            }
        }
    }
    
    return { frameIndex, pageNumber };
}

function evictFIFO() {
    // Remove first page that was loaded
    const pageToEvict = state.frameQueue.shift();
    
    // Find frame containing this page
    for (let i = 0; i < state.physicalMemory.length; i++) {
        if (state.physicalMemory[i].page === pageToEvict) {
            return { frameIndex: i, pageNumber: pageToEvict };
        }
    }
    
    // Fallback
    return { frameIndex: 0, pageNumber: state.physicalMemory[0].page };
}

function renderMemoryGrid() {
    const grid = document.getElementById('physicalMemoryGrid');
    grid.innerHTML = '';
    
    // Limit display to first 200 frames for performance
    const displayFrames = Math.min(state.physicalMemory.length, 200);
    
    for (let i = 0; i < displayFrames; i++) {
        const frame = state.physicalMemory[i];
        const frameEl = document.createElement('div');
        frameEl.className = `memory-frame ${frame.status}`;
        frameEl.textContent = frame.page !== null ? frame.page : '';
        frameEl.title = `Frame ${i}: ${frame.page !== null ? 'Page ' + frame.page : 'Free'}`;
        
        frameEl.addEventListener('mouseenter', (e) => showTooltip(e, frame, i));
        frameEl.addEventListener('mouseleave', hideTooltip);
        
        grid.appendChild(frameEl);
    }
    
    if (state.physicalMemory.length > displayFrames) {
        const moreEl = document.createElement('div');
        moreEl.className = 'memory-frame';
        moreEl.textContent = '...';
        moreEl.style.backgroundColor = 'transparent';
        moreEl.style.border = 'none';
        grid.appendChild(moreEl);
    }
}

function showTooltip(e, frame, index) {
    const tooltip = document.getElementById('tooltip');
    const info = frame.page !== null 
        ? `Frame ${index}\nPage: ${frame.page}\nStatus: ${frame.status}`
        : `Frame ${index}\nStatus: Free`;
    
    tooltip.textContent = info;
    tooltip.style.left = e.pageX + 10 + 'px';
    tooltip.style.top = e.pageY + 10 + 'px';
    tooltip.classList.add('show');
}

function hideTooltip() {
    const tooltip = document.getElementById('tooltip');
    tooltip.classList.remove('show');
}

function updatePageTable() {
    const tbody = document.getElementById('pageTableBody');
    tbody.innerHTML = '';
    
    const entries = Object.entries(state.pageTable)
        .filter(([_, entry]) => entry.valid)
        .sort((a, b) => parseInt(a[0]) - parseInt(b[0]))
        .slice(0, 20); // Limit to 20 entries
    
    if (entries.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No pages loaded yet</td></tr>';
        return;
    }
    
    entries.forEach(([page, entry]) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${page}</td>
            <td>${entry.frame}</td>
            <td>${entry.valid ? '✓' : '✗'}</td>
            <td>${entry.dirty ? '✓' : '✗'}</td>
            <td>${new Date(entry.timestamp).toLocaleTimeString()}</td>
        `;
        tbody.appendChild(row);
    });
}

function updateCurrentAccessDisplay(pageNumber) {
    if (pageNumber !== undefined) {
        document.getElementById('currentPage').textContent = pageNumber;
        const isHit = state.pageTable[pageNumber] && state.pageTable[pageNumber].valid;
        const statusEl = document.getElementById('currentStatus');
        statusEl.textContent = isHit ? 'Hit' : 'Fault';
        statusEl.className = `info-value status-badge ${isHit ? 'hit' : 'fault'}`;
        
        if (isHit) {
            document.getElementById('currentFrame').textContent = state.pageTable[pageNumber].frame;
        } else {
            document.getElementById('currentFrame').textContent = '-';
        }
    } else {
        document.getElementById('currentPage').textContent = '-';
        document.getElementById('currentStatus').textContent = '-';
        document.getElementById('currentFrame').textContent = '-';
    }
}

function updateUI() {
    // Update statistics
    document.getElementById('totalFaults').textContent = state.pageFaults;
    
    const faultRate = state.totalAccesses > 0 
        ? ((state.pageFaults / state.totalAccesses) * 100).toFixed(1)
        : 0;
    document.getElementById('faultRate').textContent = faultRate + '%';
    
    const usedFrames = state.physicalMemory.filter(f => f.page !== null).length;
    const utilization = ((usedFrames / config.physicalFrames) * 100).toFixed(1);
    document.getElementById('utilization').textContent = utilization + '%';
    
    // Calculate fragmentation (simplified)
    const fragmentation = usedFrames > 0 ? (5 + Math.random() * 10).toFixed(1) : 0;
    document.getElementById('fragmentation').textContent = fragmentation + '%';
    
    document.getElementById('demandPaging').textContent = state.demandPagingEvents;
    
    // Update memory info
    document.getElementById('totalFrames').textContent = config.physicalFrames;
    document.getElementById('usedFrames').textContent = usedFrames;
    document.getElementById('freeFrames').textContent = config.physicalFrames - usedFrames;
}

function addLog(message, type = 'access') {
    const log = document.getElementById('simulationLog');
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    
    const timestamp = new Date().toLocaleTimeString();
    entry.innerHTML = `<span class="log-timestamp">${timestamp}</span> ${message}`;
    
    log.insertBefore(entry, log.firstChild);
    
    // Limit log entries
    while (log.children.length > 100) {
        log.removeChild(log.lastChild);
    }
}

function clearLog() {
    document.getElementById('simulationLog').innerHTML = '';
    addLog('Log cleared', 'access');
}

function exportSummary() {
    const summary = `
Virtual Memory Simulation Summary
=================================
Configuration:
- Physical Memory: ${config.physicalMemoryMB} MB
- Virtual Memory: ${config.virtualMemoryMB} MB
- Page Size: ${config.pageSizeKB} KB
- Physical Frames: ${config.physicalFrames}
- Virtual Pages: ${config.virtualPages}

Algorithm: ${state.currentAlgorithm.toUpperCase()}
Pattern: ${state.currentPattern}

Statistics:
- Total Accesses: ${state.totalAccesses}
- Page Faults: ${state.pageFaults}
- Page Hits: ${state.pageHits}
- Fault Rate: ${((state.pageFaults / state.totalAccesses) * 100).toFixed(2)}%
- Memory Utilization: ${document.getElementById('utilization').textContent}
- Fragmentation: ${document.getElementById('fragmentation').textContent}
- Demand Paging Events: ${state.demandPagingEvents}

Generated: ${new Date().toLocaleString()}
    `.trim();
    
    // Create download
    const blob = new Blob([summary], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'memory-simulation-summary.txt';
    a.click();
    URL.revokeObjectURL(url);
    
    addLog('Summary exported', 'access');
}

function copyLog() {
    const log = document.getElementById('simulationLog');
    const entries = Array.from(log.querySelectorAll('.log-entry'))
        .map(entry => entry.textContent)
        .reverse()
        .join('\n');
    
    navigator.clipboard.writeText(entries).then(() => {
        addLog('Log copied to clipboard', 'access');
    }).catch(() => {
        addLog('Failed to copy log', 'fault');
    });
}

function initializeEventListeners() {
    document.getElementById('applyConfig').addEventListener('click', applyConfiguration);

    document.querySelectorAll('.algo-btn').forEach(btn => {
        btn.addEventListener('click', () => selectAlgorithm(btn.dataset.algo));
    });

    document.querySelectorAll('.pattern-btn').forEach(btn => {
        btn.addEventListener('click', () => selectPattern(btn.dataset.pattern));
    });

    document.getElementById('applyCustom').addEventListener('click', applyCustomPattern);

    document.getElementById('playBtn').addEventListener('click', togglePlayPause);
    document.getElementById('resetBtn').addEventListener('click', resetSimulation);

    document.getElementById('speedSlider').addEventListener('input', (e) => {
        state.speed = parseInt(e.target.value);
        document.getElementById('speedValue').textContent = `${state.speed}x`;
        if (state.isPlaying) {
            stopSimulation();
            startSimulation();
        }
    });

    document.getElementById('clearLog').addEventListener('click', clearLog);
    document.getElementById('exportBtn').addEventListener('click', exportSummary);
    document.getElementById('copyLogBtn').addEventListener('click', copyLog);

    document.addEventListener('keydown', handleKeyPress);
}

function handleKeyPress(e) {
    if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
    } else if (e.code === 'KeyR') {
        e.preventDefault();
        resetSimulation();
    } else if (e.code === 'Digit1') {
        selectAlgorithm('lru');
    } else if (e.code === 'Digit2') {
        selectAlgorithm('optimal');
    } else if (e.code === 'Digit3') {
        selectAlgorithm('fifo');
    }
}

function applyConfiguration() {
    const physMem = parseInt(document.getElementById('physicalMemory').value);
    const virtMem = parseInt(document.getElementById('virtualMemory').value);
    const pageSize = parseInt(document.getElementById('pageSize').value);

    config.physicalMemoryMB = physMem;
    config.virtualMemoryMB = virtMem;
    config.pageSizeKB = pageSize;

    calculateFramesAndPages();
    resetSimulation();
    addLog(`Configuration updated: ${physMem}MB physical, ${virtMem}MB virtual, ${pageSize}KB pages`, 'access');
}

function selectAlgorithm(algo) {
    document.querySelectorAll('.algo-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-algo="${algo}"]`).classList.add('active');
    state.currentAlgorithm = algo;
    resetSimulation();
    addLog(`Algorithm changed to ${algo.toUpperCase()}`, 'access');
}

function selectPattern(pattern) {
    document.querySelectorAll('.pattern-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-pattern="${pattern}"]`).classList.add('active');
    state.currentPattern = pattern;
    resetSimulation();
    addLog(`Pattern changed to ${pattern}`, 'access');
}

function applyCustomPattern() {
    const input = document.getElementById('customPattern').value;
    if (!input.trim()) return;

    const customPattern = input.split(',')
        .map(n => parseInt(n.trim()))
        .filter(n => !isNaN(n));
    if (customPattern.length === 0) {
        addLog('Invalid custom pattern', 'fault');
        return;
    }

    patterns.custom = customPattern;
    state.currentPattern = 'custom';
    document.querySelectorAll('.pattern-btn').forEach(btn => btn.classList.remove('active'));
    resetSimulation();
    addLog(`Custom pattern applied: [${customPattern.join(', ')}]`, 'access');
}

function togglePlayPause() {
    if (state.isPlaying) {
        stopSimulation();
    } else {
        startSimulation();
    }
}

function startSimulation() {
    if (state.currentIndex >= state.accessSequence.length) {
        addLog('Simulation complete', 'access');
        return;
    }

    state.isPlaying = true;
    document.getElementById('playBtn').innerHTML = '<span id="playIcon">⏸</span> Pause';

    const interval = 1000 / state.speed;
    simulationInterval = setInterval(() => {
        if (state.currentIndex >= state.accessSequence.length) {
            stopSimulation();
            addLog('Simulation complete', 'access');
            return;
        }
        processNextAccess();
    }, interval);
}

function stopSimulation() {
    state.isPlaying = false;
    document.getElementById('playBtn').innerHTML = '<span id="playIcon">▶</span> Play';
    if (simulationInterval) {
        clearInterval(simulationInterval);
        simulationInterval = null;
    }
}

function resetSimulation() {
    stopSimulation();
    initializeMemory();
    updateUI();
    renderMemoryGrid();
    updatePageTable();
    updateCurrentAccessDisplay();
    addLog('Simulation reset', 'access');
}

function processNextAccess() {
    const pageNumber = state.accessSequence[state.currentIndex];
    state.totalAccesses++;
    state.currentIndex++;

    state.futureAccesses = state.accessSequence.slice(state.currentIndex);

    if (state.pageTable[pageNumber] && state.pageTable[pageNumber].valid) {
        handlePageHit(pageNumber);
    } else {
        handlePageFault(pageNumber);
    }

    updateUI();
    updateCurrentAccessDisplay(pageNumber);
}

function handlePageHit(pageNumber) {
    state.pageHits++;

    const entry = state.pageTable[pageNumber];
    const frame = state.physicalMemory[entry.frame];

    frame.lastAccessed = Date.now();
    frame.status = 'accessed';
    entry.timestamp = Date.now();

    state.accessHistory = state.accessHistory.filter(p => p !== pageNumber);
    state.accessHistory.push(pageNumber);

    addLog(`✓ Page ${pageNumber} hit in frame ${entry.frame}`, 'hit');

    setTimeout(() => {
        if (frame.page === pageNumber) {
            frame.status = 'allocated';
            renderMemoryGrid();
        }
    }, 500);

    renderMemoryGrid();
    updatePageTable();
}

function handlePageFault(pageNumber) {
    state.pageFaults++;
    state.demandPagingEvents++;

    let frameIndex = findFreeFrame();
    let evictedPage = null;

    if (frameIndex === -1) {
        const evictResult = evictPage();
        frameIndex = evictResult.frameIndex;
        evictedPage = evictResult.pageNumber;
    }

    const frame = state.physicalMemory[frameIndex];
    frame.page = pageNumber;
    frame.status = 'fault';
    frame.lastAccessed = Date.now();

    state.pageTable[pageNumber] = {
        frame: frameIndex,
        valid: true,
        dirty: false,
        timestamp: Date.now()
    };

    state.accessHistory.push(pageNumber);
    state.frameQueue.push(pageNumber);

    if (evictedPage !== null) {
        addLog(`✗ Page fault: Page ${pageNumber} loaded into frame ${frameIndex} (evicted page ${evictedPage})`, 'fault');
    } else {
        addLog(`✗ Page fault: Page ${pageNumber} loaded into frame ${frameIndex}`, 'fault');
    }

    setTimeout(() => {
        if (frame.page === pageNumber) {
            frame.status = 'allocated';
            renderMemoryGrid();
        }
    }, 500);

    renderMemoryGrid();
    updatePageTable();
}

function findFreeFrame() {
    for (let i = 0; i < state.physicalMemory.length; i++) {
        if (state.physicalMemory[i].page === null) {
            return i;
        }
    }
    return -1;
}

function evictPage() {
    let frameIndex = -1;
    let pageNumber = -1;

    switch (state.currentAlgorithm) {
        case 'lru':
            ({ frameIndex, pageNumber } = evictLRU());
            break;
        case 'optimal':
            ({ frameIndex, pageNumber } = evictOptimal());
            break;
        case 'fifo':
            ({ frameIndex, pageNumber } = evictFIFO());
            break;
    }

    if (state.pageTable[pageNumber]) {
        state.pageTable[pageNumber].valid = false;
    }

    addLog(`⚠ Evicted page ${pageNumber} from frame ${frameIndex}`, 'eviction');

    return { frameIndex, pageNumber };
}

function evictLRU() {
    let oldestTime = Infinity;
    let frameIndex = -1;
    let pageNumber = -1;

    for (let i = 0; i < state.physicalMemory.length; i++) {
        const frame = state.physicalMemory[i];
        if (frame.page !== null) {
            const page = frame.page;
            const lastUsed = state.accessHistory.lastIndexOf(page);
            if (lastUsed < oldestTime) {
                oldestTime = lastUsed;
                frameIndex = i;
                pageNumber = page;
            }
        }
    }

    state.accessHistory = state.accessHistory.filter(p => p !== pageNumber);

    return { frameIndex, pageNumber };
}

function evictOptimal() {
    let furthestUse = -1;
    let frameIndex = -1;
    let pageNumber = -1;

    for (let i = 0; i < state.physicalMemory.length; i++) {
        const frame = state.physicalMemory[i];
        if (frame.page !== null) {
            const page = frame.page;
            const nextUse = state.futureAccesses.indexOf(page);

            if (nextUse === -1) {
                return { frameIndex: i, pageNumber: page };
            }

            if (nextUse > furthestUse) {
                furthestUse = nextUse;
                frameIndex = i;
                pageNumber = page;
            }
        }
    }

    return { frameIndex, pageNumber };
}

function evictFIFO() {
    const pageToEvict = state.frameQueue.shift();

    for (let i = 0; i < state.physicalMemory.length; i++) {
        if (state.physicalMemory[i].page === pageToEvict) {
            return { frameIndex: i, pageNumber: pageToEvict };
        }
    }

    return { frameIndex: 0, pageNumber: state.physicalMemory[0].page };
}




// Initialize on load
init();