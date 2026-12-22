---
id: fibre-and-optics
title: 'Fibre and transceivers: making the pieces match'
objectives: ['1.5', '2.4']
diagram: fibre-types
sources:
  - kind: standard
    ref: IEEE 802.3 clause 52 (10GBASE-SR and -LR)
    verify: true
  - kind: standard
    ref: ANSI/TIA-598-D (jacket colours)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 1.5 and 2.4
    verify: true
---

## Light in glass

A fibre carries light in a thin core of glass. There are two kinds, and they don't mix.

- **Multimode** (OM3, OM4) has a wider core. It's cheaper to drive, with short-wavelength lasers around 850 nm, and it reaches a few hundred metres at 10 Gb/s. Its jacket is usually **aqua**.
- **Singlemode** (OS2) has a very narrow core. It needs more precise lasers around 1310 nm or 1550 nm, and it reaches many kilometres. Its jacket is usually **yellow**.

Inside a building, multimode is common between nearby racks, and singlemode is used for long runs and between buildings. Look at the trunk's label: it tells you what kind of glass is behind the panel.

## Transceivers

A switch's fibre port is an empty **cage**. A pluggable **transceiver** goes in it and turns electrical signals into light and back. Its name tells you what it's for. **SR** (short reach) is for multimode at 850 nm. **LR** (long reach) is for singlemode at 1310 nm.

For a link to come up, everything has to agree:

1. both transceivers run at the **same speed** and **wavelength**;
2. every lead and trunk is the **fibre type** the transceivers are made for;
3. the run is within their **reach** on that fibre;
4. transmit at one end reaches receive at the other (see *Polarity*);
5. enough light arrives (see *Loss budgets*).

When a link stays down, the switch usually tells you which one failed.

## Connectors

Most patching in a data centre uses **LC duplex**: two small connectors clipped together, one fibre to transmit and one to receive. Trunks with many fibres use MPO connectors, but you'll usually meet those only at the back of a panel.

## Check before you plug

- Read the transceiver's label, not just its colour.
- Match the lead to the trunk: aqua with aqua, yellow with yellow.
- Pick the shortest lead that reaches. Loose loops of fibre bend, and tight bends lose light.
