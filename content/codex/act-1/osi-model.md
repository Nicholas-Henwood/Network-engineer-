---
id: osi-model
title: 'The layers of a network'
objectives: ['1.1', '5.1']
diagram: osi
sources:
  - kind: standard
    ref: ISO/IEC 7498-1 (the OSI reference model)
    verify: true
  - kind: rfc
    ref: IETF RFC 1122 (the Internet layers)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 1.1 and 5.1
    verify: true
---

## Why layers?

A network does many jobs at once: carry a signal, move frames between neighbours, find a way across networks, keep a conversation in order, and carry what the program means. Splitting these into **layers** lets each job be solved, and fixed, on its own.

## The seven OSI layers

| Layer | Name | Deals with | You touched |
|---|---|---|---|
| 7 | Application | What the program says | A web shop's error page |
| 6 | Presentation | How data is encoded or encrypted | |
| 5 | Session | Keeping a dialogue going | |
| 4 | Transport | Conversations between programs: TCP, UDP, ports | SSH on port 22 |
| 3 | Network | Packets between networks: IP addresses | `ping 10.20.0.11` |
| 2 | Data link | Frames on one network: MAC addresses, error checks | The MAC table, CRC errors |
| 1 | Physical | Signals: cables, light, connectors | Leads, link lights, transceivers |

## The TCP/IP model

The Internet's own model has four layers: **Link** (OSI 1–2), **Internet** (3), **Transport** (4) and **Application** (5–7). Both models describe the same traffic; people mix the words freely, so "a layer 3 problem" always means the IP level.

## Wrapping

Going down the layers, each one adds its own header around what it was given: the data goes in a TCP **segment**, that goes in an IP **packet**, and that goes in an Ethernet **frame**. The receiver unwraps them in the opposite order.

## Using it to troubleshoot

Work from the **bottom up**. No link light? Nothing above layer 1 can work yet. Link up but CRC errors? Layer 2 is throwing away frames damaged below it. Ping works but the application doesn't? Layers 1–3 are fine; look higher. Saying which layer you've ruled out tells the next person where to start.
