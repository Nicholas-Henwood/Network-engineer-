---
id: optic-health
title: 'Reading a transceiver’s health'
objectives: ['5.2', '3.2']
diagram: dom
sources:
  - kind: standard
    ref: SFF-8472 (digital diagnostic monitoring)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 5.2 and 3.2
    verify: true
---

## Transceivers report on themselves

Most transceivers measure their own temperature, supply voltage, laser current, the light they send and the light they receive. This is called **digital optical monitoring** (DOM). On a switch, `show interfaces transceiver` lists the readings, and monitoring systems keep them over time.

## Units: dBm

Light power is given in **dBm**: decibels compared with one milliwatt. The numbers for fibre links are usually negative. **−3 dBm is more light than −8 dBm.** Every 3 dB is roughly a doubling or halving.

Each transceiver has a range it's made for:
- a **lowest transmit** level: below it, the laser is weak;
- a **lowest receive** level: below it, the receiver can't read the signal reliably.

Near the bottom of the receive range the link may stay up but damage frames.

## Which end is wrong?

Compare both ends of the link:

| What you see | Likely cause |
|---|---|
| One end's **transmit** is low, and the far end receives little | That transceiver is failing |
| Both ends transmit normally, but both receive little | The fibre between them: dirt, damage, a tight bend |
| Both transmit, neither receives anything | Polarity, or the wrong fibre |

A laser that fades slowly over weeks is ageing. Replace it before it fails.

## Swapping one

1. Tell the NOC: the link will drop for a moment.
2. Unplug the lead and put a dust cap on it.
3. Take the transceiver out. Mark it as faulty, so it doesn't go back into stock.
4. Fit a new one of the **same type**.
5. Inspect the lead end, clean it if needed, and plug it in.
6. Read the levels again, clear the counters and watch for errors.
