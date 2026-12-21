---
id: data-centre-spaces
title: 'The spaces of a data centre'
objectives: ['1.6', '3.1']
diagram: dc-spaces
sources:
  - kind: standard
    ref: ANSI/TIA-942, data centre spaces
    verify: true
  - kind: objectives
    ref: N10-009 objectives 1.6 and 3.1
    verify: true
---

## Shared names

The standard TIA-942 gives names to the parts of a data centre. Sites look different, but the names mean the same thing everywhere, so a drawing or a ticket from another site still makes sense. Follow the cables from the street and you pass through them in order.

## From the street to the server

1. **Entrance room.** Carriers' cables come in here. The point where the carrier's responsibility ends and yours begins is the *demarcation point*. When a line fails, the first question is which side of it the fault is on.
2. **Main distribution area (MDA).** The centre of the cabling, with the core switches and routers. Every site has at least one.
3. **Horizontal distribution area (HDA).** Serves one group of rows, so that the cables to each rack can stay short. Big halls have several. Small ones have none and run straight from the MDA.
4. **Equipment distribution area (EDA).** The racks with the servers and storage. This is most of the floor.

The cabling between the entrance room, the MDA and the HDAs is the **backbone**. The cabling from an HDA (or the MDA) out to the racks is **horizontal** cabling.

## Outside the hall

The **network operations centre (NOC)** is where people watch the network and answer calls. It isn't one of the cabling spaces, but you'll talk to it on every job: tell the NOC before you touch anything, and again when you're done.

## Telling the MDA from an HDA

Both have switches and panels, so they look alike. Ask what would stop if it burned down. If the answer is "everything", it's the MDA. If the answer is "these six rows", it's an HDA.
