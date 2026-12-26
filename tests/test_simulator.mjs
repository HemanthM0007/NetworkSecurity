import assert from "node:assert/strict";
import {
  createInitialNetworkState,
  executeCliCommand,
  learnDeviceOnPort,
  testPacketTransfer,
} from "../simulator.js";

const state = createInitialNetworkState();

// 1. Verify VLANs 10, 20, 30 exist in show vlan brief
const vlanOut = executeCliCommand(state, "show vlan brief");
assert.match(vlanOut, /10\s+Sales/);
assert.match(vlanOut, /20\s+HR/);
assert.match(vlanOut, /30\s+IT/);

// 2. Verify VLAN isolation when inter-VLAN routing is toggled off
state.interVlanRouting = false;
const crossBlocked = testPacketTransfer(state, "Sales-PC1", "HR-PC1");
assert.equal(crossBlocked.ok, false);
assert.match(crossBlocked.reason, /isolated in separate VLANs/);

state.interVlanRouting = true;
const crossOk = testPacketTransfer(state, "Sales-PC1", "HR-PC1");
assert.equal(crossOk.ok, true);
assert.equal(crossOk.routed, true);

// 3. Configure Port Security on Fa0/16 via IOS CLI commands
const configCmds = [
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
for (const cmd of configCmds) {
  const out = executeCliCommand(state, cmd);
  assert.equal(out.startsWith("%"), false, `Unexpected error for ${cmd}: ${out}`);
}

// 4. Verify sticky MAC learned for IT-Admin-PC
const addrOut = executeCliCommand(state, "show port-security address");
assert.match(addrOut, /0050\.56cc\.3016\s+SecureSticky\s+Fa0\/16/);

// 5. Plug in ROGUE device -> triggers violation & err-disabled
const attackRes = learnDeviceOnPort(state, "Fa0/16", "ROGUE");
assert.equal(attackRes.allowed, false);
assert.equal(attackRes.violation, true);
assert.equal(state.ports["Fa0/16"].errDisabled, true);
assert.equal(state.ports["Fa0/16"].status, "err-disabled");

// 6. Verify all required show commands reflect the violation
const intStatus = executeCliCommand(state, "show interfaces status");
assert.match(intStatus, /Fa0\/16.*err-disabled/);

const psSummary = executeCliCommand(state, "show port-security");
assert.match(psSummary, /Fa0\/16.*1\s+1\s+1\s+Shutdown/);

const psFa16 = executeCliCommand(state, "show port-security interface fa0/16");
assert.match(psFa16, /Port Status\s+:\s+Secure-shutdown/);
assert.match(psFa16, /Security Violation Count\s+:\s+1/);

// 7. Remediate by reconnecting IT-Admin-PC and bouncing port (shutdown / no shutdown)
learnDeviceOnPort(state, "Fa0/16", "IT-Admin-PC");
executeCliCommand(state, "configure terminal");
executeCliCommand(state, "interface fa0/16");
executeCliCommand(state, "shutdown");
executeCliCommand(state, "no shutdown");
executeCliCommand(state, "end");

assert.equal(state.ports["Fa0/16"].errDisabled, false);
assert.equal(state.ports["Fa0/16"].status, "connected");
console.log("ALL SIMULATOR UNIT TESTS PASSED!");
