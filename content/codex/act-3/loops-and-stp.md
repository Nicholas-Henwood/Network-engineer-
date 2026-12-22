---
id: loops-and-stp
title: 'Loops and spanning tree'
objectives: ['5.3', '2.2', '5.5']
diagram: loop
sources:
  - kind: standard
    ref: IEEE 802.1Q (spanning tree, formerly IEEE 802.1D and 802.1w)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 5.3, 2.2 and 5.5
    verify: true
---

## Why a loop is so bad

A switch copies a **broadcast** out of every port in its VLAN. If there are two paths between switches, or a lead joins two ports of the same switch, the copies come back round and are copied again. Ethernet frames have no hop limit, so they never die out. Within seconds the links are full: a **broadcast storm**. Ordinary traffic is drowned, and switches may struggle to respond, even to you.

## Spanning tree

**Spanning tree** (STP; today usually the rapid version, RSTP) stops this. The switches:

1. elect a **root bridge**, the switch with the lowest priority (then lowest address);
2. work out the best path from every switch to the root;
3. **block** any other path.

A blocked port is a spare. If the working path fails, spanning tree unblocks it within moments. So a blocked port means spanning tree is doing its job: it is not a fault to "fix" by turning STP off.

To use two links between switches at once, join them in a link aggregation group: spanning tree treats the group as one link.

## Finding a storm

- **Counters**: `show interfaces counters`. The ports in the loop count frames far faster than the rest.
- **Packet tracer**: a path that comes back to a switch it has already passed through.
- **Look**: a short lead with both ends in the same switch is a classic.

## Fixing it

1. Remove what makes the loop, once the evidence shows which lead it is.
2. Turn spanning tree back on: `spanning-tree mode rapid`.
3. **Save**, or a restart brings back the setting that let the storm happen.
4. Prove it: the counters calm down and pings work again.
