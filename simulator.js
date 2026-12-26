// Enterprise VLAN & Port Security Simulation Engine
// Models Cisco IOS Switch (SW1), VLAN segmentation (Sales 10, HR 20, IT 30),
// Router-on-a-Stick (R1), Sticky MAC learning, Violation Shutdown (err-disabled),
// and authentic Cisco IOS CLI command execution.

export function createInitialNetworkState() {
  const vlans = {
    1: { id: 1, name: "default", status: "active" },
    10: { id: 10, name: "Sales", status: "active", subnet: "192.168.10.0/24", gateway: "192.168.10.1", color: "#38BDF8" },
    20: { id: 20, name: "HR", status: "active", subnet: "192.168.20.0/24", gateway: "192.168.20.1", color: "#A855F7" },
    30: { id: 30, name: "IT", status: "active", subnet: "192.168.30.0/24", gateway: "192.168.30.1", color: "#10B981" },
  };

  const devices = {
    "Sales-PC1": { name: "Sales-PC1", type: "PC", dept: "Sales", vlan: 10, ip: "192.168.10.11", mac: "00:50:56:AA:10:11", port: "Fa0/1" },
    "Sales-Laptop1": { name: "Sales-Laptop1", type: "Laptop", dept: "Sales", vlan: 10, ip: "192.168.10.12", mac: "00:50:56:AA:10:12", port: "Fa0/2" },
    "Sales-Printer1": { name: "Sales-Printer1", type: "Printer", dept: "Sales", vlan: 10, ip: "192.168.10.13", mac: "00:50:56:AA:10:13", port: "Fa0/3" },

    "HR-PC1": { name: "HR-PC1", type: "PC", dept: "HR", vlan: 20, ip: "192.168.20.11", mac: "00:50:56:BB:20:11", port: "Fa0/6" },
    "HR-Laptop1": { name: "HR-Laptop1", type: "Laptop", dept: "HR", vlan: 20, ip: "192.168.20.12", mac: "00:50:56:BB:20:12", port: "Fa0/7" },
    "HR-AP1": { name: "HR-AP1", type: "Wireless AP", dept: "HR", vlan: 20, ip: "192.168.20.15", mac: "00:50:56:BB:20:15", port: "Fa0/8" },

    "IT-Admin-PC": { name: "IT-Admin-PC", type: "PC", dept: "IT", vlan: 30, ip: "192.168.30.16", mac: "00:50:56:CC:30:16", port: "Fa0/16" },
    "IT-Laptop1": { name: "IT-Laptop1", type: "Laptop", dept: "IT", vlan: 30, ip: "192.168.30.17", mac: "00:50:56:CC:30:17", port: "Fa0/17" },
    "IT-Server1": { name: "IT-Server1", type: "Server", dept: "IT", vlan: 30, ip: "192.168.30.18", mac: "00:50:56:CC:30:18", port: "Fa0/18" },

    "ROGUE": { name: "ROGUE", type: "Unauthorized Laptop", dept: "Unknown", vlan: 30, ip: "192.168.30.99", mac: "00:0C:29:FA:99:11", port: null },
  };

  const makePort = (name, vlan, connectedDevice = null, mode = "access") => ({
    name,
    short: name.toLowerCase(),
    mode, // "access" | "trunk"
    vlan,
    adminUp: true,
    status: connectedDevice ? "connected" : mode === "trunk" ? "connected" : "notconnect",
    errDisabled: false,
    errReason: null,
    connectedDevice,
    speed: mode === "trunk" ? "a-1000" : "a-100",
    duplex: "a-full",
    portSecurity: {
      enabled: false,
      maxMac: 1,
      violationMode: "shutdown", // "shutdown" | "restrict" | "protect"
      sticky: false,
      stickyMacs: [],
      dynamicMacs: [],
      violationCount: 0,
      lastSourceMac: "0000.0000.0000",
      lastVlan: 0,
    },
  });

  const ports = {
    "Fa0/1": makePort("Fa0/1", 10, "Sales-PC1"),
    "Fa0/2": makePort("Fa0/2", 10, "Sales-Laptop1"),
    "Fa0/3": makePort("Fa0/3", 10, "Sales-Printer1"),
    "Fa0/6": makePort("Fa0/6", 20, "HR-PC1"),
    "Fa0/7": makePort("Fa0/7", 20, "HR-Laptop1"),
    "Fa0/8": makePort("Fa0/8", 20, "HR-AP1"),
    "Fa0/16": makePort("Fa0/16", 30, "IT-Admin-PC"),
    "Fa0/17": makePort("Fa0/17", 30, "IT-Laptop1"),
    "Fa0/18": makePort("Fa0/18", 30, "IT-Server1"),
    "Gi0/1": makePort("Gi0/1", 1, "Router-R1", "trunk"),
  };

  // Pre-enable Port Security on Sales/HR access ports as baseline, leaving Fa0/16 ready for live configuration or 1-click config
  for (const pName of ["Fa0/1", "Fa0/2", "Fa0/6", "Fa0/17"]) {
    const p = ports[pName];
    p.portSecurity.enabled = true;
    p.portSecurity.sticky = true;
    if (p.connectedDevice && devices[p.connectedDevice]) {
      const ciscoMac = toCiscoMac(devices[p.connectedDevice].mac);
      p.portSecurity.stickyMacs.push(ciscoMac);
      p.portSecurity.lastSourceMac = ciscoMac;
      p.portSecurity.lastVlan = p.vlan;
    }
  }

  return {
    hostname: "SW1",
    cliMode: "priv", // "user" | "priv" | "config" | "config-if" | "config-vlan"
    selectedIf: null,
    selectedVlan: null,
    interVlanRouting: true,
    vlans,
    devices,
    ports,
    syslogs: [
      { time: timestamp(), level: "INFO", msg: "%SYS-5-RESTART: System restarted -- Cisco IOS Enterprise Switch SW1 ready." },
      { time: timestamp(), level: "INFO", msg: "%VLAN-6-ACTIVE: VLANs 10 (Sales), 20 (HR), 30 (IT) active with 802.1Q trunk on Gi0/1." },
    ],
  };
}

export function timestamp() {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export function toCiscoMac(mac) {
  const hex = mac.replace(/[^0-9a-fA-F]/g, "").toLowerCase();
  if (hex.length !== 12) return mac.toLowerCase();
  return `${hex.slice(0, 4)}.${hex.slice(4, 8)}.${hex.slice(8, 12)}`;
}

export function normalizePortName(raw) {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase().replace("fastethernet", "fa").replace("gigabitethernet", "gi");
  for (const key of Object.keys(createInitialNetworkState().ports)) {
    if (key.toLowerCase() === clean) return key;
  }
  return null;
}

function addSyslog(state, level, msg) {
  state.syslogs.unshift({ time: timestamp(), level, msg });
  if (state.syslogs.length > 60) state.syslogs.pop();
}

export function learnDeviceOnPort(state, portName, deviceName) {
  const port = state.ports[portName];
  const dev = state.devices[deviceName];
  if (!port || !dev) return { allowed: false, reason: "Invalid port or device" };

  // Detach device from previous port if any
  for (const p of Object.values(state.ports)) {
    if (p.connectedDevice === deviceName && p.name !== portName) {
      p.connectedDevice = null;
      p.status = "notconnect";
    }
  }

  if (dev.port && dev.port !== portName && state.ports[dev.port]?.connectedDevice === deviceName) {
    state.ports[dev.port].connectedDevice = null;
    state.ports[dev.port].status = "notconnect";
  }

  // If another device was on portName, clear its port pointer
  if (port.connectedDevice && port.connectedDevice !== deviceName && state.devices[port.connectedDevice]) {
    state.devices[port.connectedDevice].port = null;
  }

  port.connectedDevice = deviceName;
  dev.port = portName;

  if (!port.adminUp || port.errDisabled) {
    port.status = port.errDisabled ? "err-disabled" : "disabled";
    return {
      allowed: false,
      violation: port.errDisabled,
      reason: `Port ${portName} is ${port.status}. Administrative reset required.`,
    };
  }

  const ciscoMac = toCiscoMac(dev.mac);
  const ps = port.portSecurity;

  if (!ps.enabled) {
    port.status = "connected";
    ps.lastSourceMac = ciscoMac;
    ps.lastVlan = port.vlan;
    return { allowed: true, learned: false, message: `${deviceName} connected on ${portName} (port-security inactive).` };
  }

  const knownMacs = [...ps.stickyMacs, ...ps.dynamicMacs];
  if (knownMacs.includes(ciscoMac)) {
    port.status = "connected";
    ps.lastSourceMac = ciscoMac;
    ps.lastVlan = port.vlan;
    return { allowed: true, learned: false, message: `Authorized MAC ${ciscoMac} (${deviceName}) verified on ${portName}.` };
  }

  if (knownMacs.length < ps.maxMac) {
    port.status = "connected";
    if (ps.sticky) {
      ps.stickyMacs.push(ciscoMac);
    } else {
      ps.dynamicMacs.push(ciscoMac);
    }
    ps.lastSourceMac = ciscoMac;
    ps.lastVlan = port.vlan;
    addSyslog(
      state,
      "INFO",
      `%PORT_SECURITY-6-MAC_LEARNED: ${ps.sticky ? "Sticky" : "Dynamic"} MAC ${ciscoMac} (${deviceName}) bound to ${portName} (VLAN ${port.vlan}).`
    );
    return {
      allowed: true,
      learned: true,
      message: `${ps.sticky ? "Sticky" : "Dynamic"} MAC ${ciscoMac} learned for ${deviceName} on ${portName}.`,
    };
  }

  // VIOLATION DETECTED!
  ps.violationCount += 1;
  ps.lastSourceMac = ciscoMac;
  ps.lastVlan = port.vlan;

  addSyslog(
    state,
    "CRITICAL",
    `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${ciscoMac} (${deviceName}) on port ${portName}.`
  );

  if (ps.violationMode === "shutdown") {
    port.errDisabled = true;
    port.errReason = "psecure-violation";
    port.status = "err-disabled";
    addSyslog(
      state,
      "CRITICAL",
      `%PM-4-ERR_DISABLE: psecure-violation error detected on ${portName}, putting ${portName} in err-disable state.`
    );
    addSyslog(
      state,
      "WARN",
      `%LINEPROTO-5-UPDOWN: Line protocol on Interface FastEthernet0/${portName.split("/")[1]}, changed state to down`
    );
  }

  return {
    allowed: false,
    violation: true,
    mode: ps.violationMode,
    reason: `SECURITY VIOLATION on ${portName}! Unauthorized MAC ${ciscoMac} (${deviceName}) rejected; port entered ${port.status}.`,
  };
}

export function testPacketTransfer(state, srcName, dstName) {
  const src = state.devices[srcName];
  const dst = state.devices[dstName];
  if (!src || !dst) return { ok: false, path: [], reason: "Device not found." };
  if (srcName === dstName) return { ok: false, path: [], reason: "Select two different devices." };

  const srcPort = src.port ? state.ports[src.port] : null;
  const dstPort = dst.port ? state.ports[dst.port] : null;

  if (!srcPort || srcPort.status !== "connected") {
    return {
      ok: false,
      blockedAt: src.port || srcName,
      path: [srcName],
      reason: `Source ${srcName} cannot transmit: port ${src.port || "unplugged"} is ${srcPort ? srcPort.status : "disconnected"}.`,
    };
  }
  if (!dstPort || dstPort.status !== "connected") {
    return {
      ok: false,
      blockedAt: dst.port || dstName,
      path: [srcName, "SW1"],
      reason: `Destination ${dstName} unreachable: port ${dst.port || "unplugged"} is ${dstPort ? dstPort.status : "disconnected"}.`,
    };
  }

  // Check if source MAC is authorized on its port
  if (srcPort.portSecurity.enabled) {
    const srcMac = toCiscoMac(src.mac);
    const known = [...srcPort.portSecurity.stickyMacs, ...srcPort.portSecurity.dynamicMacs];
    if (!known.includes(srcMac)) {
      const viol = learnDeviceOnPort(state, srcPort.name, srcName);
      return { ok: false, blockedAt: srcPort.name, path: [srcName, srcPort.name], reason: viol.reason };
    }
  }

  if (srcPort.vlan === dstPort.vlan) {
    return {
      ok: true,
      sameVlan: true,
      vlan: srcPort.vlan,
      path: [srcName, "SW1", dstName],
      reason: `ICMP Echo Reply (VLAN ${srcPort.vlan} intra-VLAN switching via SW1): 0% loss, <1ms.`,
    };
  }

  if (!state.interVlanRouting) {
    return {
      ok: false,
      sameVlan: false,
      blockedAt: "VLAN-Isolation",
      path: [srcName, "SW1"],
      reason: `Blocked: ${srcName} (VLAN ${srcPort.vlan}) and ${dstName} (VLAN ${dstPort.vlan}) are isolated in separate VLANs and Inter-VLAN routing is disabled.`,
    };
  }

  return {
    ok: true,
    sameVlan: false,
    routed: true,
    path: [srcName, "SW1", "Router-R1", "SW1", dstName],
    reason: `ICMP Echo Reply routed via R1 (802.1Q trunk Gi0/1): VLAN ${srcPort.vlan} -> R1 -> VLAN ${dstPort.vlan} (2ms).`,
  };
}

export function getPrompt(state) {
  if (state.cliMode === "user") return `${state.hostname}>`;
  if (state.cliMode === "priv") return `${state.hostname}#`;
  if (state.cliMode === "config") return `${state.hostname}(config)#`;
  if (state.cliMode === "config-if") return `${state.hostname}(config-if)#`;
  if (state.cliMode === "config-vlan") return `${state.hostname}(config-vlan)#`;
  return `${state.hostname}#`;
}

export function executeCliCommand(state, rawInput) {
  const cmd = rawInput.trim();
  if (!cmd) return "";
  const lower = cmd.toLowerCase();
  const tokens = cmd.split(/\s+/);
  const tLower = tokens.map((t) => t.toLowerCase());

  // Mode transitions
  if (lower === "enable" || lower === "en") {
    state.cliMode = "priv";
    return "";
  }
  if (lower === "exit") {
    if (state.cliMode === "config-if" || state.cliMode === "config-vlan") state.cliMode = "config";
    else if (state.cliMode === "config") state.cliMode = "priv";
    else if (state.cliMode === "priv") state.cliMode = "user";
    return "";
  }
  if (lower === "end") {
    state.cliMode = "priv";
    state.selectedIf = null;
    state.selectedVlan = null;
    return "";
  }
  if (lower === "configure terminal" || lower === "conf t") {
    state.cliMode = "config";
    return "Enter configuration commands, one per line.  End with CNTL/Z.";
  }

  // Verification SHOW commands (work in priv or via 'do show ...')
  const showCmd = lower.startsWith("do ") ? lower.slice(3).trim() : lower;

  if (showCmd === "vlan brief" || showCmd === "show vlan brief" || showCmd === "sh vlan br" || showCmd === "sh vlan brief") {
    return formatShowVlanBrief(state);
  }
  if (showCmd === "show interfaces status" || showCmd === "sh int status") {
    return formatShowInterfacesStatus(state);
  }
  if (showCmd === "show port-security" || showCmd === "sh port-security") {
    return formatShowPortSecuritySummary(state);
  }
  if (showCmd.startsWith("show port-security interface ") || showCmd.startsWith("sh port-security int ")) {
    const ifArg = showCmd.split(/\s+/).pop();
    const pName = normalizePortName(ifArg);
    if (!pName) return `% Invalid input detected at '^' marker (unknown interface ${ifArg}).`;
    return formatShowPortSecurityInterface(state, pName);
  }
  if (showCmd === "show port-security address" || showCmd === "sh port-security address") {
    return formatShowPortSecurityAddress(state);
  }
  if (showCmd === "show mac address-table" || showCmd === "sh mac address-table") {
    return formatShowMacTable(state);
  }
  if (showCmd === "show running-config" || showCmd === "sh run") {
    return formatRunningConfig(state);
  }

  if (lower === "help" || lower === "?") {
    return [
      "Available Verification & Config Commands:",
      "  show vlan brief",
      "  show interfaces status",
      "  show port-security",
      "  show port-security interface fa0/16",
      "  show port-security address",
      "  show mac address-table",
      "  configure terminal -> interface fa0/16",
      "  switchport mode access | switchport access vlan <10|20|30>",
      "  switchport port-security [maximum <n> | violation shutdown|restrict|protect | mac-address sticky]",
      "  shutdown | no shutdown",
      "  ping <ip-address>",
    ].join("\n");
  }

  // Ping command
  if (tLower[0] === "ping" && tokens[1]) {
    const targetIp = tokens[1];
    const dstDev = Object.values(state.devices).find((d) => d.ip === targetIp);
    if (!dstDev) return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${targetIp}, timeout is 2 seconds:\n.....\nSuccess rate is 0 percent (0/5)`;
    const srcDev = state.devices["IT-Admin-PC"];
    const res = testPacketTransfer(state, srcDev.name, dstDev.name);
    if (res.ok) {
      return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${targetIp}, timeout is 2 seconds:\n!!!!!\nSuccess rate is 100 percent (5/5), round-trip min/avg/max = 1/2/3 ms\n(${res.reason})`;
    }
    return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${targetIp}, timeout is 2 seconds:\n.....\nSuccess rate is 0 percent (0/5)\n(${res.reason})`;
  }

  // Global Config commands
  if (state.cliMode === "config") {
    if (tLower[0] === "vlan" && tokens[1]) {
      const vid = parseInt(tokens[1], 10);
      if (!Number.isNaN(vid) && vid >= 1 && vid <= 4094) {
        if (!state.vlans[vid]) {
          state.vlans[vid] = { id: vid, name: `VLAN${String(vid).padStart(4, "0")}`, status: "active", color: "#F59E0B" };
        }
        state.selectedVlan = vid;
        state.cliMode = "config-vlan";
        return "";
      }
    }
    if ((tLower[0] === "interface" || tLower[0] === "int") && tokens[1]) {
      const pName = normalizePortName(tokens[1]);
      if (!pName) return `% Invalid interface: ${tokens[1]}`;
      state.selectedIf = pName;
      state.cliMode = "config-if";
      return "";
    }
  }

  if (state.cliMode === "config-vlan" && state.selectedVlan) {
    if (tLower[0] === "name" && tokens[1]) {
      state.vlans[state.selectedVlan].name = tokens.slice(1).join(" ");
      return "";
    }
  }

  // Interface Config commands
  if (state.cliMode === "config-if" && state.selectedIf) {
    const port = state.ports[state.selectedIf];
    if (lower === "switchport mode access") {
      port.mode = "access";
      return "";
    }
    if (lower === "switchport mode trunk") {
      port.mode = "trunk";
      return "";
    }
    if (lower.startsWith("switchport access vlan ")) {
      const vid = parseInt(tokens[3], 10);
      if (!state.vlans[vid]) return `% Access VLAN does not exist. Creating vlan ${vid}`;
      port.vlan = vid;
      return "";
    }
    if (lower === "switchport port-security") {
      if (port.mode !== "access") return `Command rejected: ${port.name} is a dynamic/trunk port.`;
      port.portSecurity.enabled = true;
      addSyslog(state, "INFO", `%PORT_SECURITY-6-ENABLED: Port security enabled on ${port.name}.`);
      return "";
    }
    if (lower.startsWith("switchport port-security maximum ")) {
      const maxVal = parseInt(tokens[3], 10);
      if (Number.isNaN(maxVal) || maxVal < 1 || maxVal > 132) return "% Invalid maximum value.";
      port.portSecurity.maxMac = maxVal;
      return "";
    }
    if (lower.startsWith("switchport port-security violation ")) {
      const vMode = tLower[3];
      if (!["shutdown", "restrict", "protect"].includes(vMode)) return "% Invalid violation mode.";
      port.portSecurity.violationMode = vMode;
      return "";
    }
    if (lower === "switchport port-security mac-address sticky") {
      port.portSecurity.sticky = true;
      if (port.connectedDevice && state.devices[port.connectedDevice] && !port.errDisabled) {
        const cmac = toCiscoMac(state.devices[port.connectedDevice].mac);
        if (!port.portSecurity.stickyMacs.includes(cmac) && port.portSecurity.stickyMacs.length < port.portSecurity.maxMac) {
          port.portSecurity.stickyMacs.push(cmac);
          port.portSecurity.lastSourceMac = cmac;
          port.portSecurity.lastVlan = port.vlan;
        }
      }
      return "";
    }
    if (lower === "shutdown" || lower === "shut") {
      port.adminUp = false;
      port.errDisabled = false;
      port.errReason = null;
      port.status = "disabled";
      addSyslog(state, "WARN", `%LINK-5-CHANGED: Interface ${port.name}, changed state to administratively down`);
      return "";
    }
    if (lower === "no shutdown" || lower === "no shut") {
      port.adminUp = true;
      port.errDisabled = false;
      port.errReason = null;
      if (port.connectedDevice) {
        const res = learnDeviceOnPort(state, port.name, port.connectedDevice);
        if (!res.allowed) return res.reason;
      } else {
        port.status = port.mode === "trunk" ? "connected" : "notconnect";
      }
      addSyslog(state, "INFO", `%LINK-3-UPDOWN: Interface ${port.name}, changed state to up`);
      return "";
    }
  }

  return `% Invalid input detected at '^' marker. Type "help" for supported commands.`;
}

function formatShowVlanBrief(state) {
  const lines = [
    "VLAN Name                             Status    Ports",
    "---- -------------------------------- --------- -------------------------------",
  ];
  for (const v of Object.values(state.vlans).sort((a, b) => a.id - b.id)) {
    const assigned = Object.values(state.ports)
      .filter((p) => p.mode === "access" && p.vlan === v.id)
      .map((p) => p.name)
      .join(", ");
    lines.push(`${String(v.id).padEnd(4)} ${v.name.padEnd(32)} ${v.status.padEnd(9)} ${assigned}`);
  }
  return lines.join("\n");
}

function formatShowInterfacesStatus(state) {
  const lines = [
    "Port      Name               Status       Vlan       Duplex  Speed Type",
  ];
  for (const p of Object.values(state.ports)) {
    const desc = (p.connectedDevice || "").slice(0, 18).padEnd(18);
    const vlanCol = p.mode === "trunk" ? "trunk" : String(p.vlan);
    lines.push(
      `${p.name.padEnd(9)} ${desc} ${p.status.padEnd(12)} ${vlanCol.padEnd(10)} ${p.duplex.padEnd(7)} ${p.speed.padEnd(5)} 10/100BaseTX`
    );
  }
  return lines.join("\n");
}

function formatShowPortSecuritySummary(state) {
  const lines = [
    "Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action",
    "               (Count)       (Count)          (Count)",
    "---------------------------------------------------------------------------",
  ];
  for (const p of Object.values(state.ports)) {
    if (!p.portSecurity.enabled) continue;
    const ps = p.portSecurity;
    const cur = ps.stickyMacs.length + ps.dynamicMacs.length;
    const action = ps.violationMode.charAt(0).toUpperCase() + ps.violationMode.slice(1);
    lines.push(
      `${p.name.padEnd(12)} ${String(ps.maxMac).padStart(10)} ${String(cur).padStart(13)} ${String(ps.violationCount).padStart(16)}    ${action}`
    );
  }
  lines.push("---------------------------------------------------------------------------");
  return lines.join("\n");
}

function formatShowPortSecurityInterface(state, portName) {
  const p = state.ports[portName];
  const ps = p.portSecurity;
  const portStatus = !ps.enabled
    ? "Disabled"
    : p.errDisabled
      ? "Secure-shutdown"
      : p.status === "connected"
        ? "Secure-up"
        : "Secure-down";

  return [
    `Port Security              : ${ps.enabled ? "Enabled" : "Disabled"}`,
    `Port Status                : ${portStatus}`,
    `Violation Mode             : ${ps.violationMode.charAt(0).toUpperCase() + ps.violationMode.slice(1)}`,
    `Aging Time                 : 0 mins`,
    `Aging Type                 : Absolute`,
    `SecureStatic Address Aging : Disabled`,
    `Maximum MAC Addresses      : ${ps.maxMac}`,
    `Total MAC Addresses        : ${ps.stickyMacs.length + ps.dynamicMacs.length}`,
    `Configured MAC Addresses   : 0`,
    `Sticky MAC Addresses       : ${ps.stickyMacs.length}`,
    `Last Source Address:Vlan   : ${ps.lastSourceMac}:${ps.lastVlan}`,
    `Security Violation Count   : ${ps.violationCount}`,
  ].join("\n");
}

function formatShowPortSecurityAddress(state) {
  const lines = [
    "               Secure Mac Address Table",
    "-----------------------------------------------------------------------------",
    "Vlan    Mac Address       Type                          Ports   Remaining Age",
    "                                                                   (mins)",
    "----    -----------       ----                          -----   -------------",
  ];
  let total = 0;
  for (const p of Object.values(state.ports)) {
    for (const mac of p.portSecurity.stickyMacs) {
      total += 1;
      lines.push(`${String(p.vlan).padEnd(7)} ${mac.padEnd(17)} SecureSticky                  ${p.name.padEnd(7)} -`);
    }
    for (const mac of p.portSecurity.dynamicMacs) {
      total += 1;
      lines.push(`${String(p.vlan).padEnd(7)} ${mac.padEnd(17)} SecureDynamic                 ${p.name.padEnd(7)} -`);
    }
  }
  lines.push("-----------------------------------------------------------------------------");
  lines.push(`Total Addresses in System (excluding one mac per port)     : ${Math.max(0, total - 1)}`);
  lines.push("Max Addresses limit in System (excluding one mac per port) : 8192");
  return lines.join("\n");
}

function formatShowMacTable(state) {
  const lines = [
    "          Mac Address Table",
    "-------------------------------------------",
    "Vlan    Mac Address       Type        Ports",
    "----    -----------       --------    -----",
  ];
  for (const p of Object.values(state.ports)) {
    if (p.connectedDevice && state.devices[p.connectedDevice] && p.status === "connected") {
      const mac = toCiscoMac(state.devices[p.connectedDevice].mac);
      const t = p.portSecurity.stickyMacs.includes(mac) ? "STATIC" : "DYNAMIC";
      lines.push(`${String(p.vlan).padEnd(7)} ${mac.padEnd(17)} ${t.padEnd(11)} ${p.name}`);
    }
  }
  return lines.join("\n");
}

function formatRunningConfig(state) {
  const p16 = state.ports["Fa0/16"];
  const ps = p16.portSecurity;
  const lines = [
    `hostname ${state.hostname}`,
    "!",
    "interface FastEthernet0/16",
    ` switchport access vlan ${p16.vlan}`,
    ` switchport mode ${p16.mode}`,
  ];
  if (ps.enabled) {
    lines.push(" switchport port-security");
    if (ps.maxMac !== 1) lines.push(` switchport port-security maximum ${ps.maxMac}`);
    lines.push(` switchport port-security violation ${ps.violationMode}`);
    if (ps.sticky) lines.push(" switchport port-security mac-address sticky");
    for (const m of ps.stickyMacs) {
      lines.push(` switchport port-security mac-address sticky ${m}`);
    }
  }
  lines.push("!");
  return lines.join("\n");
}
