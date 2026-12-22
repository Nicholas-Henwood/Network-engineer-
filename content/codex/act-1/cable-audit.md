---
id: cable-audit
title: 'Passing a cable audit'
objectives: ['3.1', '2.4', '5.2']
diagram: audit
sources:
  - kind: standard
    ref: ANSI/TIA-606-D (administration and labelling)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 3.1, 2.4 and 5.2
    verify: true
---

## What an audit checks

An audit compares the racks with the **records**: the rack plans and the **patch schedule**, a list of every lead and the two ports it joins. Auditors look for:

- **Labels**: both ends of every lead, to the site scheme, matching the schedule.
- **Lengths**: each lead close to the length its route needs. Spare length coiled in a rack blocks air and hides which lead is which.
- **Leads to nowhere**: plugged in at one end only, or patched but not on the schedule. They confuse the next person and can make a loop if someone plugs them in.
- **Routing**: leads in the cable managers, not across the front of equipment, with gentle bends.

## The label scheme

This site labels each end with both ends' positions: `rack-U-port / rack-U-port`. Read one label and you can walk to the other end without tracing the cable. The device labels follow the same pattern: `A02-U20 SRV-02`.

## Working on live leads

A tidy-up is still a change. Replacing a live lead drops that service, even for a minute. Before you unplug:

1. Tell the **NOC**, so the alarm is expected.
2. Agree a **moment with the customer**, through the NOC or the change process.
3. Have the replacement ready: certified, the right length, labels printed.

Then swap it, label it, and prove the service is back (a ping, or the customer confirms).

## Keep it right as you go

Updating the schedule and labels at the time of every change is far easier than finding out at an audit what nobody wrote down.
