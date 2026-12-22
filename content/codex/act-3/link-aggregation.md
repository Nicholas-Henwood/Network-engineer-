---
id: link-aggregation
title: 'Link aggregation (LACP)'
objectives: ['2.2', '3.3']
diagram: lacp
sources:
  - kind: standard
    ref: IEEE 802.1AX (link aggregation, LACP)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 2.2 and 3.3
    verify: true
---

## Two links, working as one

**Link aggregation** joins several links between the same two devices into one logical link. It gives:

- **redundancy**: if a lead, port or transceiver fails, traffic carries on over the others;
- **more total capacity**: many conversations are spread across the members.

On a server it's called a **bond** (Linux) or **team**; on a switch, a **port-channel** or **LAG**. Spanning tree sees the whole group as one link, so nothing is blocked.

## LACP

**LACP** (Link Aggregation Control Protocol, IEEE 802.1AX) lets both ends agree on the group. Each end sends LACP messages on every member. A link joins the group only if the messages show it reaches the same partner, which protects against a lead plugged into the wrong place.

In **active** mode a port starts the conversation; in passive mode it only answers. At least one end must be active.

## Setting it up on the switch

```
interface ethernet 1/5
 channel-group 1 mode active
interface ethernet 1/6
 channel-group 1 mode active
interface port-channel 1
 switchport access vlan 20
```

Settings on the port-channel reach every member, so the members always match. Members must also match in speed.

## Speed: one conversation, one link

Frames of one conversation always use the same member, so they arrive in order. One big file copy on a bond of two 10 Gb/s links still tops out at 10 Gb/s. Many conversations together can use both.

## Check it, then test it

- Server: `cat /proc/net/bonding/bond0` shows the partner and the active members.
- Switch: `show etherchannel summary`.

Then pull one lead while you ping across. A backup path that has never been tested isn't one you can trust.
