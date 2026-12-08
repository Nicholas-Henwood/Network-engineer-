---
id: racking-and-power
title: 'Racking a server: U, rails, airflow and A+B power'
objectives: ['2.4', '3.1']
diagram: rack-power
sources:
  - kind: standard
    ref: EIA-310-E, rack unit height
    verify: true
  - kind: objectives
    ref: N10-009 objectives 2.4 and 3.1
    verify: true
  - kind: game
    ref: JNB1 hall layout, PDUs and labelling scheme
---

## Rack units

Racks are measured in **rack units (U)**. One U is 1.75 inches, or 44.45 mm, and the slots are numbered from the bottom up. A "2U" server needs two slots. When we say a server is at U20, we mean its lowest slot is U20, so a 2U server fills U20 and U21.

## Rails

Heavy equipment such as servers sits on **rails** that screw into the rack's posts. Fit the rails first, at the U the rack plan gives you, then slide the server on. Lighter gear such as switches and patch panels bolts straight to the posts with **ears**.

## Airflow

Racks stand in rows. The fronts of one row face the fronts of the next across a **cold aisle**, where chilled air comes up. The backs face a **hot aisle**, where exhaust is carried away. Almost every server draws air in at its front and pushes it out of the back, so it must be mounted with its front facing the cold aisle. A server mounted backwards breathes its neighbours' exhaust and overheats.

## A and B power

Each rack has two **PDUs** (power distribution units), fed from separate supplies: feed A and feed B. A server with two **power supplies (PSUs)** gets one cord to each PDU. Either PSU can run the server alone, so if a breaker trips or a whole feed goes down, the server keeps running on the other side. Two cords to the same PDU look tidy but give no protection at all.

## Labels and records

When the work is done, label the device so anyone can match it to the records. On this site a device label is the rack, the lowest U and the host name, for example `A02-U20 SRV-02`. Real sites also update their **DCIM** (data centre infrastructure management) records and close the change ticket, so the paperwork matches what is in the rack.
