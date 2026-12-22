---
id: managing-switches
title: 'Setting up a new switch'
objectives: ['3.5', '2.2', '4.3']
diagram: management
sources:
  - kind: objectives
    ref: N10-009 objectives 3.5, 2.2 and 4.3
    verify: true
  - kind: standard
    ref: IETF RFC 4253 (SSH transport)
    verify: true
---

## Start at the console

A switch out of the box has a default name, no address and no users. You can't reach it over the network yet, so you plug a **console cable** into its console port and use a terminal on your laptop. The console works even when the network doesn't, which is why it is also the way back in after a mistake.

## In-band and out-of-band

- **In-band** management travels over the same network as everything else. Here it has its own VLAN (99), so customers can't reach the switches.
- **Out-of-band** management uses a separate network or console server, which stays up even when the main network is down.

A **jump host** is one server the team logs in to first, and manages everything else from.

## The basic set-up

1. **Name it** to the site scheme (`hostname A02-SW1`), so every prompt and log says where you are.
2. **Give it an address** on the management VLAN. The address goes on the VLAN's interface (`interface vlan 99`), not on a port.
3. **Let that VLAN reach it.** The uplink must be a trunk that carries the management VLAN at both ends.
4. **Add a local user** with a strong password. Never keep the default login.
5. **Turn on SSH**: create encryption keys first, then turn it on. SSH encrypts everything; Telnet sends passwords as plain text, so it stays off.
6. **Save** (`write memory`). What you type is the *running* configuration. It only survives a restart once it is saved as the *startup* configuration.

## Prove it

Log in over SSH from the jump host, the way the team will use it. If that works, you can unplug the console.
