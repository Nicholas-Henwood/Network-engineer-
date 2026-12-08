---
id: copper-faults
title: 'Copper faults: when the link is up but traffic suffers'
objectives: ['5.1', '5.2', '5.5', '1.5']
diagram: split-pair
sources:
  - kind: standard
    ref: ANSI/TIA-568.2-D, pin and pair assignments
    verify: true
  - kind: objectives
    ref: N10-009 objectives 5.1, 5.2, 5.5 and 1.5
    verify: true
---

## Up does not mean healthy

A link light only says the two ends can hear each other. A damaged cable can still bring the link up at full speed while it quietly spoils some of the frames that cross it. Users notice slow, stalling transfers long before anything goes dark.

## Read the counters

Every port counts what it sees. The one to watch for cabling trouble is **CRC errors**: frames that arrived damaged, so their checksum no longer matches. A few may be old history, but a number that keeps climbing means something is wrong right now, usually at layer 1. Look at it on the switch with `show interfaces <port>`, or on a Linux host with `ethtool -S eth0`. Lost pings tell the same story from the user's side.

## Split pairs

Inside a copper cable, eight wires are twisted together in four pairs. The twist is what cancels noise. In a **split pair**, every pin is still wired to the matching pin at the far end, but one signal travels on two wires from different pairs. The pin map looks perfect, so a simple continuity tester passes it. Under real traffic, though, noise gets in and frames are damaged. A certifier catches it because it tests the pairing, not just the pins.

## Work like a technician

1. **Find out first.** Ask what changed, read the counters, run a ping. Don't touch anything yet.
2. **Make a theory.** Rising CRC errors on one port point at that port's cabling.
3. **Test it.** Unplug the suspect lead and certify it.
4. **Fix it.** Take the bad lead out of service, then certify the replacement *before* you fit it.
5. **Prove it.** Clear the counters so old totals don't hide anything, wait, and check that no new errors appear and pings get through.
6. **Write it up.** Record what you found, what you changed and the evidence that it worked.
