---
id: fibre-cleaning
title: 'Inspect, clean, inspect: and the loss budget'
objectives: ['5.2', '5.1']
diagram: end-faces
sources:
  - kind: standard
    ref: IEC 61300-3-35 (end-face inspection)
    verify: true
  - kind: standard
    ref: ANSI/TIA-568.3-D (loss budget values)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 5.2 and 5.1
    verify: true
---

## Dirt is the usual culprit

The core of a multimode fibre is thinner than a hair, and a singlemode core is far thinner. A speck of dust or a fingerprint on the end face blocks part of the light and reflects some back. The link may stay up while frames are damaged, which looks just like a copper fault: errors climbing on a port that says it's fine.

## Look first

An **inspection scope** shows you the end face, magnified. Use it on a connector you've unplugged, with the other end disconnected too. **Never look into a fibre with your eye.** The light is often invisible and can damage your sight.

What you might see:
- **clean**: an even, clear face;
- **dust**: separate specks. One clean usually clears it;
- **oil** from a finger: a smear. It often needs two cleans;
- **scratches or chips**: damage. Cleaning won't fix it, so the lead is replaced.

## The routine

**Inspect → clean if needed → inspect again → plug in.** Do it for both sides of every connection: the lead and the port it goes into. Clean only with proper fibre cleaners. A shirt or a tissue moves the dirt around and adds fluff.

## Measure the loss

A **light source** at one end and a **power meter** at the other measure how much light the whole run loses, in **dB**.

The **loss budget** is the most a run of this design may lose. Add up:
- an allowance for each mated connector pair;
- an allowance for each splice;
- an allowance per kilometre of glass.

If the measured loss is under the budget, the run passes. If it's over, find out why: usually a dirty or damaged connector, sometimes a tight bend.

Test from one equipment end to the other, so the result includes every lead and trunk the light really goes through.

## Prove the fix

Clear the switch's counters after the work, wait, and check that no new errors appear. Keep the scope and loss results with the ticket.
