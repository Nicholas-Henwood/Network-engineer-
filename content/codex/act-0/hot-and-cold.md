---
id: hot-and-cold
title: 'Hot aisle, cold aisle'
objectives: ['2.4', '5.1']
diagram: airflow
sources:
  - kind: objectives
    ref: N10-009 objective 2.4
    verify: true
  - kind: game
    ref: Rack air model (docs/VERIFY.md game values)
---

## Where the air goes

Nearly all the power a server uses turns into heat. Fans pull cool air in at the front, push it past the hot parts and blow it out at the back. So racks stand front to front and back to back:

- the **cold aisle**, where the fronts face each other and the cooling delivers cool air;
- the **hot aisle**, where the backs face each other and warm air is taken away to be cooled again.

Everything works as long as the two kinds of air don't mix.

## Two ways to mix them

**A gap in the rack.** An empty position is a hole between the aisles. Hot air comes back through it and straight into the servers next to it. A **blanking panel** closes the hole. It's a plain plate, and it does more for cooling than almost anything else at its price.

**A device the wrong way round.** It takes in hot air and blows even hotter air into the cold aisle, where its neighbours breathe it in. Check the airflow direction of switches in particular. Their ports often face the hot aisle, so they need the version that breathes from the other side.

## The number that matters

Watch the **intake** temperature: the air going *into* the equipment. The hot aisle is meant to be hot. On a floor plan, compare a rack with its neighbours. If one is warmer, the cause is in that rack. If they all are, look at the cooling.

## Working on a warm rack

1. Read the temperatures before you change anything.
2. Look at the front of the rack. Are there gaps? Can you see ports where there should be fans?
3. Fix every cause, not just the first one.
4. Wait. Air and metal take a few minutes to settle.
5. Read the temperatures again. That's your proof.
