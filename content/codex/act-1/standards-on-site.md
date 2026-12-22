---
id: standards-on-site
title: 'Standards on site: TIA and ISO/IEC'
objectives: ['1.5', '3.1']
diagram: tia-iso
sources:
  - kind: standard
    ref: ISO/IEC 11801-1 and 11801-5 (generic cabling; data centres)
    verify: true
  - kind: standard
    ref: ANSI/TIA-568.0-E and ANSI/TIA-942 (current revisions)
    verify: true
  - kind: objectives
    ref: N10-009 objectives 1.5 and 3.1
    verify: true
---

## Two families, one kind of cabling

Two families of standards describe structured cabling:

- **TIA** (the American standards): TIA-568 for cabling, TIA-942 for data centres, TIA-606 for labelling.
- **ISO/IEC** (the international standards): ISO/IEC 11801 for cabling (part 5 covers data centres), and ISO/IEC 22237 or EN 50600 for data centre facilities.

South African specifications use either family, or both. The ideas are the same; mostly the **words** differ.

## Spaces and distributors

| ISO/IEC 11801 | TIA |
|---|---|
| External network interface (ENI) | Entrance room |
| Main distributor (MD) | Main cross-connect, in the MDA |
| Zone distributor (ZD) | Horizontal cross-connect, in the HDA |
| Local distribution point (LDP) | Zone outlet or consolidation point, in the ZDA |
| Equipment outlet (EO) | Equipment outlet, in the EDA |
| Floor distributor (FD), in offices | Horizontal cross-connect, in a telecommunications room |

## Class and Category

TIA uses **Category** for everything: a Category 6A cable, a Category 6A channel. ISO/IEC uses **Category** for the parts and **Class** for the finished channel or link:

| Parts (Category) | Channel (ISO Class) |
|---|---|
| Category 5e | Class D |
| Category 6 | Class E |
| Category 6A | Class EA |

So a specification asking for "Class EA channels" needs Category 6A parts throughout.

## Words that are the same

**Channel** (everything between the two pieces of equipment, patch leads included) and **permanent link** (the installed cable, panel to outlet) mean the same in both.

## On site

Check which standard and edition the specification names. Test to its limits (certifiers can do either), and use its words in your test reports and handover.
