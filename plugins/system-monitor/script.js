// System Monitor logic
const cpuVal = document.getElementById('cpu-val');
const cpuBar = document.getElementById('cpu-bar');
const memVal = document.getElementById('mem-val');
const memBar = document.getElementById('mem-bar');
const memTotal = document.getElementById('mem-total');
const cpuCoresContainer = document.getElementById('cpu-cores-container');

let previousCpus = [];

window.addEventListener('message', (event) => {
  if (!event.data || typeof event.data !== 'object') return;
  const { type, payload } = event.data;
  
  if (type === 'sysmon:data' && payload && typeof payload === 'object') {
    updateSystemStats(payload);
  }
});

function calculateCpuUsage(cpus) {
  if (previousCpus.length === 0) {
    previousCpus = cpus;
    return { overall: 0, cores: cpus.map(() => 0) };
  }

  let totalIdle = 0, totalTick = 0;
  const coreUsages = [];

  for (let i = 0; i < cpus.length; i++) {
    const cpu = cpus[i];
    const prev = previousCpus[i] || cpu;
    
    let idle = 0, total = 0;
    let prevIdle = 0, prevTotal = 0;
    
    for (const type in cpu.times) {
      total += cpu.times[type];
      if (type === 'idle') idle = cpu.times[type];
    }
    for (const type in prev.times) {
      prevTotal += prev.times[type];
      if (type === 'idle') prevIdle = prev.times[type];
    }

    const idleDiff = idle - prevIdle;
    const totalDiff = total - prevTotal;
    const usage = totalDiff === 0 ? 0 : 100 - ~~(100 * idleDiff / totalDiff);
    
    coreUsages.push(usage);
    totalIdle += idleDiff;
    totalTick += totalDiff;
  }

  previousCpus = cpus;
  const overall = totalTick === 0 ? 0 : 100 - ~~(100 * totalIdle / totalTick);
  
  return { overall, cores: coreUsages };
}

function clampPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function updateSystemStats(data) {
  const { cpus, mem } = data;
  
  if (cpus && cpus.overall !== undefined && Array.isArray(cpus.cores)) {
    // New Rust Sysprobe Format
    const overallPct = clampPercent(cpus.overall);
    
    cpuVal.textContent = `${Math.round(overallPct)}%`;
    cpuBar.style.width = `${overallPct}%`;
    
    // Render cores using DOM nodes rather than innerHTML
    if (cpuCoresContainer.children.length === 0) {
      const fragment = document.createDocumentFragment();
      cpus.cores.forEach((usage, i) => {
        const pct = clampPercent(usage);
        const box = document.createElement('div');
        box.className = 'core-box';

        const fill = document.createElement('div');
        fill.className = 'core-fill';
        fill.id = `core-fill-${i}`;
        fill.style.height = `${pct}%`;

        const text = document.createElement('div');
        text.className = 'core-text';
        text.append(`C${i} `);

        const span = document.createElement('span');
        span.id = `core-val-${i}`;
        span.textContent = `${Math.round(pct)}%`;
        text.appendChild(span);

        box.append(fill, text);
        fragment.appendChild(box);
      });
      cpuCoresContainer.replaceChildren(fragment);
    } else {
      cpus.cores.forEach((usage, i) => {
        const pct = clampPercent(usage);
        const fill = document.getElementById(`core-fill-${i}`);
        const val = document.getElementById(`core-val-${i}`);
        if (fill && val) {
          fill.style.height = `${pct}%`;
          val.textContent = `${Math.round(pct)}%`;
        }
      });
    }
  }

  if (mem) {
    const totalGb = (mem.total / (1024 ** 3)).toFixed(1);
    const freeGb = (mem.free / (1024 ** 3)).toFixed(1);
    const usedGb = (mem.used !== undefined ? mem.used : mem.total - mem.free) / (1024 ** 3);
    const memUsage = Math.round((usedGb / (mem.total / (1024 ** 3))) * 100);
    
    memTotal.textContent = totalGb;
    memVal.textContent = `${memUsage}%`;
    memBar.style.width = `${memUsage}%`;
  }
}

// Request initial data or notify ready
window.parent.postMessage({ type: 'plugin:ready', pluginId: 'com.getssh.sysmon' }, '*');
