# Badge

A status, always with its dot and its word — colour never carries the meaning alone.

**Tones.** `neutral` for resting states, `brand` for "in progress with us" and the «جديدة» mark, `success` for a good outcome, `info` for "waiting on someone else", `warning` for something the office must still do («بلا إثبات»), `danger` for a block («منتهي»).

**Consumer provides.** The status word from the shipping dictionary (`ENUM_LABEL`), never a raw code, and the tone the status maps to. The map lives in one place so a status has the same colour on every screen.

**Don't.** Invent a tone per screen; put a sentence in a badge; use a badge as a button.
