---
id: site-access
title: 'Getting in: badges, logs and the mantrap'
objectives: ['4.1']
diagram: mantrap
sources:
  - kind: objectives
    ref: N10-009 objective 4.1 (physical security)
    verify: true
  - kind: game
    ref: JNB1 site access rules (fictional)
---

## Why a network engineer cares about doors

Every password and firewall rule assumes that nobody can walk up to the equipment. Someone standing at a rack can unplug it, copy a disk or plug in a device of their own. So the first layer of network security is a locked door and a record of who went through it.

## Layers

A data centre is built like an onion. Outside is **public** space such as reception. Next come **controlled** areas, such as the NOC and the plant room, for people with a reason to be there. In the middle is the **white space**: the hall with the racks. Each step inwards needs more proof, and fewer people have it.

## Who are you, and why are you here?

- **Badge.** It opens doors in *your* name. Never lend it, never borrow one, and wear it where others can see it.
- **Log.** Who came, for whom, on which ticket, and when they went in and out. It answers questions after an incident, and it tells the fire marshal who is still inside.
- **Escort.** A visitor stays with a named member of staff until they leave the site.

## The mantrap

A mantrap is a small space with two doors that can't both be open. You badge in, the first door closes behind you, and only then does the second one open. That gives one entry in the log for each person, and nobody can slip in behind you.

## Tailgating

Tailgating is following someone through a secure door without using your own badge. It works because people are polite: full hands, a forgotten badge, a friendly face. Often it's innocent. You can't tell, so the answer is the same every time: "Sorry, I can't let you in. Security will help you." Then tell security.
