---
id: vlans-and-trunks
title: 'VLANs and trunks'
objectives: ['2.2', '4.3']
diagram: vlans
sources:
  - kind: standard
    ref: IEEE 802.1Q (VLAN tagging)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 2.2 and 4.3
    verify: true
---

## One switch, several networks

A **VLAN** (virtual LAN) splits a switch into separate networks. Devices in VLAN 20 only hear VLAN 20: its traffic and its broadcasts never reach VLAN 30 on the same switch. To cross from one VLAN to another, traffic has to go through a router or firewall, where rules decide what may pass.

In a colocation hall this keeps customers apart. Each customer gets a VLAN number from the site's **VLAN plan**.

## Access ports

A server is plugged into an **access port**, which belongs to one VLAN. The server doesn't know VLANs exist: it just sends ordinary frames, and the switch puts them in that port's VLAN.

```
interface ethernet 1/10
 switchport access vlan 30
```

## Trunks

Between switches, one link has to carry many VLANs. A **trunk** does this by adding a small **tag** (four bytes, defined in IEEE 802.1Q) to each frame, with the VLAN number in it. The far switch reads the tag and keeps the frame in the right VLAN.

One VLAN on a trunk, the **native VLAN**, is sent without a tag. Both ends must agree on it.

## Allow only what's needed

A trunk carries every VLAN unless you list them:

```
switchport trunk allowed vlan 20,30,40,99
```

Trimming the list keeps broadcasts away from switches that don't need them and limits how far a mistake spreads. Two rules:

- The VLANs must **exist** on both switches, and the list should match at **both ends**.
- Keep the **management VLAN** on the list if you manage the far switch through this trunk, or you lock yourself out.

## Check it

`show vlan brief` lists VLANs and their ports. `show interfaces trunk` shows what each trunk carries and whether the far end matches.
