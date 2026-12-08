---
id: structured-cabling
title: 'Structured cabling: leads, panels, permanent links and channels'
objectives: ['1.5', '2.4', '3.1', '5.5']
diagram: channel
sources:
  - kind: standard
    ref: ANSI/TIA-568.2-D, permanent link and channel
    verify: true
  - kind: standard
    ref: IEEE 802.3 clause 55, 10GBASE-T
    verify: true
  - kind: objectives
    ref: N10-009 objectives 1.5, 2.4, 3.1 and 5.5
    verify: true
  - kind: game
    ref: Site labelling scheme
---

## Why structure?

Running a cable straight from every server to the switch soon makes a tangle that nobody can trace. Instead, sites install fixed cables once and patch to them.

## The parts

- A **patch panel** is a row of ports in the rack. Behind it, cables run through the overhead tray to a panel in another rack.
- The installed cable from one panel to the other is the **permanent link**. It stays put for years.
- A **patch lead** is a short cable with a plug at each end. It joins a device to a panel port.
- The whole path the signal travels, from device to device, leads included, is the **channel**.

## Length limits

For twisted-pair copper, a channel can be up to 100 m long. The permanent link can be up to 90 m, which leaves room for the leads at both ends. Category matters too: Cat6A carries 10 Gb/s over the full distance, while Cat6 only manages 10 Gb/s over a much shorter run.

## Certify, then patch

A **certifier** tests a link from both ends: the main unit plugs into one panel port and the remote unit into the other. It checks that every wire arrives on the right pin, that the pairs are twisted together correctly, and that the length is within the limit. Test a permanent link while its panel ports are still empty, before any equipment depends on it.

## Sensible leads

Pick the shortest stock lead that reaches without pulling. Long loops of spare cable block airflow and make tracing harder.

## Labels

A patch lead carries the same label at both ends, naming both of its ports. On this site a port is written as rack, lowest U, then the port's own label, so a lead from srv-02 to the panel reads `A02-U20-ETH0 / A02-U42-P05`. With both ends labelled, you can trace any lead from either side without pulling on it.

## Checking it works

A link light shows the signal arrives. `show interfaces status` on the switch confirms the speed, and a ping proves traffic flows end to end.
