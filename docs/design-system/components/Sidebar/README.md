# Sidebar

ADDITION (the owner liked this behaviour in the Lovable prototype). The navy rail with the lockup, collapsible groups and a collapse-to-icons toggle.

**Motion.** A group opens by animating its height (320ms, ease-out) and its chevron turns; the rail collapses from sidebar-width to sidebar-width-collapsed in 320ms, labels fading first. The active item carries the one amber mark of the rail.

**Rules.** The rail is the only navigation. Pages, home screens and dashboards never repeat it as a grid of cards. The rail remembers its collapsed state per person.

**Consumer provides.** The groups and items the person's role can open (already computed in `destinations.ts`), the current route, the office name.
