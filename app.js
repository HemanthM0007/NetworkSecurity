import {
  createInitialNetworkState,
  executeCliCommand,
  getPrompt,
  learnDeviceOnPort,
  testPacketTransfer,
} from "./simulator.js";

let state = createInitialNetworkState();
let lastPacketAnim = null;

const topoSvg = document.getElementById("topo-svg");
const cliOutput = document.getElementById("cli-output");
const cliPrompt = document.getElementById("cli-prompt");
const cliInput = document.getElementById("cli-input");
const cliForm = document.getElementById("cli-form");
const eventBanner = document.getElementById("event-banner");
const portTableBody = document.getElementById("port-table-body");
const syslogList = document.getElementById("syslog-list");
const pingSrc = document.getElementById("ping-src");
const pingDst = document.getElementById("ping-dst");

function appendCliLine(text, cls = "") {
  if (!text) return;
  const div = document.createElement("div");
  if (cls) div.className = cls;
  div.textContent = text;
  cliOutput.appendChild(div);
  cliOutput.scrollTop = cliOutput.scrollHeight;
}

function runAndLogCommand(cmd) {
  appendCliLine(`${getPrompt(state)} ${cmd}`, "cli-cmd");
  const out = executeCliCommand(state, cmd);
  if (out) {
    appendCliLine(out, out.startsWith("%") ? "cli-err" : "");
  }
}

function setBanner(msg, type = "info") {
  eventBanner.textContent = msg;
  eventBanner.className = `banner-status ${type === "error" ? "error" : type === "success" ? "success" : ""}`;
}

function setActiveStep(stepId) {
  document.querySelectorAll(".step-btn").forEach((b) => b.classList.remove("active"));
  document.getElementById(stepId)?.classList.add("active");
}

function renderStatusPills() {
  const p16 = state.ports["Fa0/16"];
  const totalViol = Object.values(state.ports).reduce((acc, p) => acc + p.portSecurity.violationCount, 0);

  const pillP16 = document.getElementById("pill-p16");
  const pillViol = document.getElementById("pill-violations");

  if (p16.errDisabled) {
    pillP16.textContent = "Fa0/16: ERR-DISABLED";
    pillP16.className = "pill danger";
  } else if (p16.portSecurity.enabled) {
    pillP16.textContent = `Fa0/16: Secured (${p16.portSecurity.stickyMacs.length}/1 MAC)`;
    pillP16.className = "pill ok";
  } else {
    pillP16.textContent = "Fa0/16: Port-Security Off";
    pillP16.className = "pill";
  }

  pillViol.textContent = `Violations: ${totalViol}`;
  pillViol.className = totalViol > 0 ? "pill danger" : "pill";

  const btnRouting = document.getElementById("btn-toggle-routing");
  btnRouting.textContent = `Inter-VLAN Routing: ${state.interVlanRouting ? "ON" : "OFF"}`;
}

function renderPortTable() {
  portTableBody.innerHTML = "";
  for (const p of Object.values(state.ports)) {
    const tr = document.createElement("tr");
    const statusCls = p.errDisabled ? "err" : p.status === "connected" ? "up" : "down";
    const macs = [...p.portSecurity.stickyMacs, ...p.portSecurity.dynamicMacs].join(", ") || "—";
    const vlanInfo = p.mode === "trunk" ? "Trunk (10,20,30)" : `VLAN ${p.vlan} (${state.vlans[p.vlan]?.name || ""})`;
    tr.innerHTML = `
      <td class="mono" style="font-weight:700; color:#fff;">${p.name}</td>
      <td>${p.connectedDevice || "—"}</td>
      <td>${vlanInfo}</td>
      <td><span class="badge ${statusCls}">${p.status}</span></td>
      <td>${p.portSecurity.enabled ? (p.portSecurity.sticky ? "Sticky (Max 1)" : "Enabled") : "Disabled"}</td>
      <td class="mono" style="font-size:0.7rem;">${macs}</td>
      <td class="mono" style="font-weight:700; color:${p.portSecurity.violationCount > 0 ? "#fca5a5" : "#94a3b8"};">${p.portSecurity.violationCount}</td>
    `;
    portTableBody.appendChild(tr);
  }
}

function renderSyslogs() {
  syslogList.innerHTML = "";
  for (const s of state.syslogs) {
    const div = document.createElement("div");
    div.className = `syslog-item ${s.level}`;
    div.textContent = `[${s.time}] ${s.msg}`;
    syslogList.appendChild(div);
  }
}

function renderTopology() {
  const p16 = state.ports["Fa0/16"];
  const fa16Device = p16.connectedDevice || "Unplugged";
  const rogueConnected = fa16Device === "ROGUE";

  const nodes = {
    "Router-R1": { x: 410, y: 58, label: "R1 (Router-on-a-Stick)", sub: "802.1Q Trunk Gi0/0.{10,20,30}", color: "#f59e0b" },
    "SW1": { x: 410, y: 170, label: "SW1 (Enterprise Switch)", sub: "VLANs 10, 20, 30 + Port-Security", color: "#38bdf8" },

    // Sales VLAN 10
    "Sales-PC1": { x: 85, y: 315, label: "Sales-PC1", sub: "192.168.10.11 • Fa0/1", color: "#38bdf8" },
    "Sales-Laptop1": { x: 85, y: 390, label: "Sales-Laptop1", sub: "192.168.10.12 • Fa0/2", color: "#38bdf8" },
    "Sales-Printer1": { x: 205, y: 390, label: "Sales-Printer1", sub: "192.168.10.13 • Fa0/3", color: "#38bdf8" },

    // HR VLAN 20
    "HR-PC1": { x: 345, y: 315, label: "HR-PC1", sub: "192.168.20.11 • Fa0/6", color: "#a855f7" },
    "HR-Laptop1": { x: 345, y: 390, label: "HR-Laptop1", sub: "192.168.20.12 • Fa0/7", color: "#a855f7" },
    "HR-AP1": { x: 465, y: 390, label: "HR-AP1 (Wireless)", sub: "192.168.20.15 • Fa0/8", color: "#a855f7" },

    // IT VLAN 30
    "IT-Laptop1": { x: 605, y: 390, label: "IT-Laptop1", sub: "192.168.30.17 • Fa0/17", color: "#10b981" },
    "IT-Server1": { x: 735, y: 390, label: "IT-Server1", sub: "192.168.30.18 • Fa0/18", color: "#10b981" },
  };

  // Dynamic Fa0/16 slot
  const fa16Node = rogueConnected
    ? { x: 635, y: 300, label: "ROGUE (Unauthorized)", sub: "00:0C:29:FA:99:11 • Fa0/16", color: "#ef4444" }
    : { x: 635, y: 300, label: "IT-Admin-PC", sub: "192.168.30.16 • Fa0/16", color: "#10b981" };

  const linkStroke = (portName, defaultColor) => {
    const port = state.ports[portName];
    if (!port) return "#475569";
    if (port.errDisabled) return "#ef4444";
    if (port.status === "connected") return defaultColor;
    return "#475569";
  };

  let packetSvg = "";
  if (lastPacketAnim) {
    const color = lastPacketAnim.ok ? "#34d399" : "#ef4444";
    packetSvg = `<text x="410" y="232" text-anchor="middle" fill="${color}" font-size="11" font-weight="700">${lastPacketAnim.label}</text>`;
  }

  topoSvg.innerHTML = `
    <defs>
      <filter id="glowRed"><feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#ef4444"/></filter>
    </defs>

    <!-- VLAN Logical Zones -->
    <rect x="18" y="258" width="248" height="190" rx="14" fill="rgba(56,189,248,0.06)" stroke="rgba(56,189,248,0.35)" stroke-dasharray="5 4"/>
    <text x="30" y="278" fill="#38bdf8" font-size="11" font-weight="700">VLAN 10 — SALES (192.168.10.0/24)</text>

    <rect x="282" y="258" width="248" height="190" rx="14" fill="rgba(168,85,247,0.06)" stroke="rgba(168,85,247,0.35)" stroke-dasharray="5 4"/>
    <text x="294" y="278" fill="#c084fc" font-size="11" font-weight="700">VLAN 20 — HR (192.168.20.0/24)</text>

    <rect x="546" y="258" width="256" height="190" rx="14" fill="rgba(16,185,129,0.06)" stroke="rgba(16,185,129,0.35)" stroke-dasharray="5 4"/>
    <text x="558" y="278" fill="#34d399" font-size="11" font-weight="700">VLAN 30 — IT (192.168.30.0/24)</text>

    <!-- Trunk Link R1 <-> SW1 -->
    <line x1="410" y1="84" x2="410" y2="146" stroke="${state.interVlanRouting ? "#f59e0b" : "#475569"}" stroke-width="3.5" stroke-dasharray="6 4"/>
    <text x="422" y="120" fill="#fbbf24" font-size="10" font-weight="600">802.1Q Trunk (Gi0/1)</text>

    <!-- Access Links -->
    <line x1="410" y1="194" x2="85" y2="300" stroke="${linkStroke("Fa0/1", "#38bdf8")}" stroke-width="2"/>
    <line x1="410" y1="194" x2="85" y2="375" stroke="${linkStroke("Fa0/2", "#38bdf8")}" stroke-width="1.6"/>
    <line x1="410" y1="194" x2="205" y2="375" stroke="${linkStroke("Fa0/3", "#38bdf8")}" stroke-width="1.6"/>

    <line x1="410" y1="194" x2="345" y2="300" stroke="${linkStroke("Fa0/6", "#a855f7")}" stroke-width="2"/>
    <line x1="410" y1="194" x2="345" y2="375" stroke="${linkStroke("Fa0/7", "#a855f7")}" stroke-width="1.6"/>
    <line x1="410" y1="194" x2="465" y2="375" stroke="${linkStroke("Fa0/8", "#a855f7")}" stroke-width="1.6"/>

    <line x1="410" y1="194" x2="605" y2="375" stroke="${linkStroke("Fa0/17", "#10b981")}" stroke-width="1.6"/>
    <line x1="410" y1="194" x2="735" y2="375" stroke="${linkStroke("Fa0/18", "#10b981")}" stroke-width="1.6"/>

    <!-- Secured Port Fa0/16 Link -->
    <line x1="410" y1="194" x2="${fa16Node.x}" y2="${fa16Node.y - 16}"
      stroke="${linkStroke("Fa0/16", "#10b981")}"
      stroke-width="3.5"
      ${p16.errDisabled ? 'stroke-dasharray="6 4" filter="url(#glowRed)"' : ""} />
    <rect x="520" y="220" width="96" height="20" rx="6" fill="${p16.errDisabled ? "#7f1d1d" : "#064e3b"}" stroke="${p16.errDisabled ? "#ef4444" : "#10b981"}"/>
    <text x="568" y="234" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">
      Fa0/16: ${p16.errDisabled ? "ERR-DISABLED" : p16.portSecurity.enabled ? "SECURED" : "OPEN"}
    </text>

    ${packetSvg}

    <!-- Router R1 -->
    <g transform="translate(320, 26)">
      <rect width="180" height="56" rx="12" fill="#131c31" stroke="#f59e0b" stroke-width="2"/>
      <text x="90" y="24" text-anchor="middle" fill="#fff" font-size="12" font-weight="800">${nodes["Router-R1"].label}</text>
      <text x="90" y="41" text-anchor="middle" fill="#fbbf24" font-size="10">${nodes["Router-R1"].sub}</text>
    </g>

    <!-- Switch SW1 -->
    <g transform="translate(300, 144)">
      <rect width="220" height="52" rx="12" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
      <text x="110" y="23" text-anchor="middle" fill="#fff" font-size="12" font-weight="800">${nodes["SW1"].label}</text>
      <text x="110" y="39" text-anchor="middle" fill="#7dd3fc" font-size="10">${nodes["SW1"].sub}</text>
    </g>

    <!-- Device Cards -->
    ${Object.entries(nodes)
      .filter(([k]) => k !== "Router-R1" && k !== "SW1")
      .map(([, n]) => `
        <g transform="translate(${n.x - 56}, ${n.y - 14})">
          <rect width="112" height="44" rx="9" fill="#0f172a" stroke="${n.color}" stroke-width="1.4"/>
          <text x="56" y="18" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700">${n.label}</text>
          <text x="56" y="33" text-anchor="middle" fill="#94a3b8" font-size="8.5">${n.sub}</text>
        </g>
      `).join("")}

    <!-- Dynamic Fa0/16 Device -->
    <g transform="translate(${fa16Node.x - 66}, ${fa16Node.y - 16})">
      <rect width="132" height="48" rx="10" fill="${p16.errDisabled ? "#450a0a" : "#0f172a"}" stroke="${fa16Node.color}" stroke-width="2.2"/>
      <text x="66" y="19" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="800">${fa16Node.label}</text>
      <text x="66" y="35" text-anchor="middle" fill="${p16.errDisabled ? "#fca5a5" : "#94a3b8"}" font-size="8.5">${fa16Node.sub}</text>
    </g>

    <!-- Standby ROGUE indicator when not plugged -->
    ${!rogueConnected ? `
      <g transform="translate(658, 130)">
        <rect width="142" height="46" rx="10" fill="rgba(127,29,29,0.22)" stroke="rgba(239,68,68,0.55)" stroke-dasharray="4 3"/>
        <text x="71" y="19" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-weight="800">ROGUE (Unplugged)</text>
        <text x="71" y="34" text-anchor="middle" fill="#f87171" font-size="8.5">MAC 00:0C:29:FA:99:11</text>
      </g>
    ` : ""}
  `;
}

function populateDeviceSelectors() {
  const names = Object.keys(state.devices);
  const prevSrc = pingSrc.value || "Sales-PC1";
  const prevDst = pingDst.value || "HR-PC1";
  pingSrc.innerHTML = names.map((n) => `<option value="${n}">${n} (${state.devices[n].ip})</option>`).join("");
  pingDst.innerHTML = names.map((n) => `<option value="${n}">${n} (${state.devices[n].ip})</option>`).join("");
  pingSrc.value = prevSrc;
  pingDst.value = prevDst;
}

function renderAll() {
  cliPrompt.textContent = getPrompt(state);
  renderStatusPills();
  renderTopology();
  renderPortTable();
  renderSyslogs();
}

// Guided Demo Step Handlers
document.getElementById("step-1").addEventListener("click", () => {
  setActiveStep("step-1");
  runAndLogCommand("show vlan brief");
  setBanner("Step 1: Departmental VLANs 10 (Sales), 20 (HR), and 30 (IT) isolate broadcast domains across SW1.", "info");
  renderAll();
});

document.getElementById("step-2").addEventListener("click", () => {
  setActiveStep("step-2");
  const cmds = [
    "configure terminal",
    "interface fa0/16",
    "switchport mode access",
    "switchport access vlan 30",
    "switchport port-security",
    "switchport port-security maximum 1",
    "switchport port-security violation shutdown",
    "switchport port-security mac-address sticky",
    "end",
  ];
  for (const c of cmds) runAndLogCommand(c);
  setBanner("Step 2: Port Security enabled on Fa0/16 (VLAN 30, maximum 1 MAC, sticky learning, violation shutdown).", "success");
  renderAll();
});

document.getElementById("step-3").addEventListener("click", () => {
  setActiveStep("step-3");
  const res = learnDeviceOnPort(state, "Fa0/16", "IT-Admin-PC");
  runAndLogCommand("show port-security address");
  lastPacketAnim = { ok: true, label: "Authorized Frame: IT-Admin-PC -> IT-Server1 (Sticky MAC Verified)" };
  setBanner(`Step 3: ${res.message || "IT-Admin-PC authorized and sticky MAC saved."}`, "success");
  renderAll();
});

document.getElementById("step-4").addEventListener("click", () => {
  setActiveStep("step-4");
  const res = learnDeviceOnPort(state, "Fa0/16", "ROGUE");
  runAndLogCommand("show port-security interface fa0/16");
  lastPacketAnim = { ok: false, label: "BLOCKED! ROGUE MAC Mismatch -> Fa0/16 err-disabled" };
  setBanner(`Step 4: ${res.reason}`, "error");
  renderAll();
});

document.getElementById("step-5").addEventListener("click", () => {
  setActiveStep("step-5");
  learnDeviceOnPort(state, "Fa0/16", "IT-Admin-PC");
  const cmds = ["configure terminal", "interface fa0/16", "shutdown", "no shutdown", "end", "show interfaces status"];
  for (const c of cmds) runAndLogCommand(c);
  lastPacketAnim = { ok: true, label: "Recovered: Fa0/16 Restored to Connected (IT-Admin-PC)" };
  setBanner("Step 5: ROGUE removed, IT-Admin-PC reconnected, and Fa0/16 restored via shutdown / no shutdown.", "success");
  renderAll();
});

// Manual controls
document.getElementById("btn-plug-rogue").addEventListener("click", () => {
  const res = learnDeviceOnPort(state, "Fa0/16", "ROGUE");
  lastPacketAnim = { ok: res.allowed, label: res.allowed ? "ROGUE Connected" : "ROGUE BLOCKED (err-disabled)" };
  setBanner(res.reason || res.message, res.allowed ? "info" : "error");
  renderAll();
});

document.getElementById("btn-plug-it").addEventListener("click", () => {
  const res = learnDeviceOnPort(state, "Fa0/16", "IT-Admin-PC");
  lastPacketAnim = { ok: res.allowed, label: res.allowed ? "IT-Admin-PC Connected" : "Port still err-disabled (run shut / no shut)" };
  setBanner(res.reason || res.message, res.allowed ? "success" : "error");
  renderAll();
});

document.getElementById("btn-ping").addEventListener("click", () => {
  const res = testPacketTransfer(state, pingSrc.value, pingDst.value);
  lastPacketAnim = { ok: res.ok, label: `${pingSrc.value} -> ${pingDst.value}: ${res.ok ? "ICMP OK" : "BLOCKED"}` };
  setBanner(res.reason, res.ok ? "success" : "error");
  renderAll();
});

document.getElementById("btn-toggle-routing").addEventListener("click", () => {
  state.interVlanRouting = !state.interVlanRouting;
  setBanner(
    state.interVlanRouting
      ? "Router R1 Inter-VLAN Routing enabled (cross-VLAN traffic routed via 802.1Q)."
      : "Inter-VLAN Routing disabled — departments are strictly isolated to their own VLANs.",
    "info"
  );
  renderAll();
});

document.getElementById("btn-reset").addEventListener("click", () => {
  state = createInitialNetworkState();
  lastPacketAnim = null;
  cliOutput.innerHTML = "";
  appendCliLine("SW1 Cisco IOS Simulator initialized. Type 'help' or click a Verification Command below.");
  setActiveStep("step-1");
  setBanner("Lab reset to initial state.", "info");
  populateDeviceSelectors();
  renderAll();
});

// CLI Terminal input & quick command chips
cliForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const cmd = cliInput.value.trim();
  if (!cmd) return;
  runAndLogCommand(cmd);
  cliInput.value = "";
  renderAll();
});

document.querySelectorAll(".cmd-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const cmd = chip.getAttribute("data-cmd");
    if (cmd) {
      runAndLogCommand(cmd);
      renderAll();
    }
  });
});

// Initial boot
appendCliLine("SW1 Cisco IOS Simulator initialized. Type 'help' or click a Verification Command below.");
populateDeviceSelectors();
renderAll();
