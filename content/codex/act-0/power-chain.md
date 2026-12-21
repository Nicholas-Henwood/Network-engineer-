---
id: power-chain
title: 'The power chain, and where your side starts'
objectives: ['3.3', '2.4']
diagram: power-chain
sources:
  - kind: objectives
    ref: N10-009 objectives 3.3 and 2.4
    verify: true
  - kind: standard
    ref: SANS 10142-1 and the Electrical Installation Regulations, 2009
    verify: true
---

## From the street to the server

1. **Grid.** The normal supply, through the site's own transformer.
2. **Generators.** Diesel engines that take over when the grid is off. They need time to start.
3. **ATS.** The automatic transfer switch joins the site to the grid *or* to the generators, never both.
4. **UPS.** An uninterruptible power supply. Its batteries carry the load with no gap at all, but only for minutes.
5. **Distribution boards.** Circuit breakers that split the supply into circuits.
6. **Rack PDUs.** The outlet strips inside a rack. Each rack has one on feed A and one on feed B.

There are two of nearly everything after the ATS, so that one failure, or one service visit, never takes a rack down.

## What happens when the grid fails

- The UPS batteries take the load at once. The servers notice nothing.
- After a few seconds the generators get the start signal, in case it was only a dip.
- When they're at speed, the ATS moves the site over to them. The batteries start charging again.
- When the grid returns, the ATS waits until it's steady, then moves back. The generators run on without a load to cool down.

If the generators don't start, the batteries are all there is. That's when people move quickly.

## Where your side starts

As a technician you may plug equipment into a **rack PDU** and read its meter. Everything before that outlet is part of the building's electrical installation: boards, breakers, wiring, UPS and ATS. In South Africa that work is reserved for qualified, registered electricians.

So if a breaker trips, don't reset it and don't open the board. Say what you saw, log a job for the electrician, and move the affected equipment's cords only if your procedure tells you to.
