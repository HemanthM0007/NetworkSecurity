# Cisco Packet Tracer Lab Guide: VLAN & Port Security

This guide matches the exact topology and commands implemented in the interactive web simulator (`index.html`).

## 1. Topology & Addressing Table

| Device | Department | VLAN | Interface | IP Address | Subnet Mask | Default Gateway |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **R1** | Core Router | Trunk | `Gi0/0.10` | `192.168.10.1` | `255.255.255.0` | — |
| **R1** | Core Router | Trunk | `Gi0/0.20` | `192.168.20.1` | `255.255.255.0` | — |
| **R1** | Core Router | Trunk | `Gi0/0.30` | `192.168.30.1` | `255.255.255.0` | — |
| **Sales-PC1** | Sales | 10 | `SW1 Fa0/1` | `192.168.10.11` | `255.255.255.0` | `192.168.10.1` |
| **Sales-Laptop1** | Sales | 10 | `SW1 Fa0/2` | `192.168.10.12` | `255.255.255.0` | `192.168.10.1` |
| **Sales-Printer1** | Sales | 10 | `SW1 Fa0/3` | `192.168.10.13` | `255.255.255.0` | `192.168.10.1` |
| **HR-PC1** | HR | 20 | `SW1 Fa0/6` | `192.168.20.11` | `255.255.255.0` | `192.168.20.1` |
| **HR-Laptop1** | HR | 20 | `SW1 Fa0/7` | `192.168.20.12` | `255.255.255.0` | `192.168.20.1` |
| **HR-AP1** | HR | 20 | `SW1 Fa0/8` | `192.168.20.15` | `255.255.255.0` | `192.168.20.1` |
| **IT-Admin-PC** | IT | 30 | `SW1 Fa0/16` | `192.168.30.16` | `255.255.255.0` | `192.168.30.1` |
| **IT-Laptop1** | IT | 30 | `SW1 Fa0/17` | `192.168.30.17` | `255.255.255.0` | `192.168.30.1` |
| **IT-Server1** | IT | 30 | `SW1 Fa0/18` | `192.168.30.18` | `255.255.255.0` | `192.168.30.1` |
| **ROGUE** | Unauthorized | 30 (Attempt) | `SW1 Fa0/16` | `192.168.30.99` | `255.255.255.0` | `192.168.30.1` |

## 2. Step-by-Step Lab Procedure

1. Apply `configs/switch-vlan-portsec.ios` to **SW1** (2960-24TT) and `configs/router-on-a-stick.ios` to **R1** (2911/1941).
2. Send a ping from **IT-Admin-PC** (`192.168.30.16`) to `192.168.30.18` (**IT-Server1**) so **SW1** dynamically learns and sticks the MAC address of **IT-Admin-PC** onto `Fa0/16`.
3. Disconnect the copper straight-through cable from **IT-Admin-PC** and connect it to **ROGUE**.
4. Send a ping from **ROGUE** to `192.168.30.18`. Observe the port link LED turn **amber/red** as `Fa0/16` enters `err-disabled`.
5. Run the verification commands in `configs/verification.ios` on **SW1** CLI to inspect the violation counter and sticky MAC table.
6. Reconnect **IT-Admin-PC** and execute `shutdown` followed by `no shutdown` on `Fa0/16` to restore normal operation.
