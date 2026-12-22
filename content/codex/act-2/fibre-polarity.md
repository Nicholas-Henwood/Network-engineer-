---
id: fibre-polarity
title: 'Polarity: transmit has to reach receive'
objectives: ['5.2', '1.5']
diagram: polarity
sources:
  - kind: standard
    ref: ANSI/TIA-568.3-D (duplex polarity)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 5.2 and 1.5
    verify: true
---

## Two fibres, two directions

A duplex link uses one fibre for each direction. Each transceiver sends on its **transmit** side and listens on its **receive** side. So somewhere between them the two fibres have to cross, so that each transmit reaches the other end's receive.

## Crossings add up

A standard duplex lead crosses the pair once: position A at one end becomes position B at the other. Trunks are designed so that a whole run, leads and trunk together, ends up crossed. If one piece is the wrong way round, the run is **straight**: transmit meets transmit, and nothing arrives at either receiver.

The link stays down, and both transceivers report **no light received**, even though both are sending. That pattern points to polarity rather than a dead laser or dirt.

## Finding it with red light

A **visual fault locator** (VFL) shines bright visible red light into a fibre. Put it on fibre 1 at one end and look at which fibre glows at the other:
- on a correct run, it comes out of **fibre 2** (crossed);
- on a reversed run, it comes out of **fibre 1** (straight).

Test the whole run from one equipment end to the other, then test one lead at a time to find the piece that is wrong.

## Fixing it

Fix it where it is wrong, not where it is easy. If one lead is reversed, that lead is the fault. Many LC duplex clips let you swap the two connectors over. Then test again: red light should come out of fibre 2, and the link should come up.

Note the change on the ticket. A lead that was flipped once to "make it work" causes the next problem somewhere else.
