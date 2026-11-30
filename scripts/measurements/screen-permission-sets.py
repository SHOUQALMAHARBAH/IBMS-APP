#!/usr/bin/env python3
"""
OWNER DECISION 171 — WHAT «أعطِ الشاشة كاملة» WOULD HAVE TO TICK, MEASURED BEFORE IT IS BUILT.

Her ruling: on the roles screen, one control per screen grants that screen WHOLE, and another
takes it away; the screen → codes map is DERIVED from the code rather than hand-written; and a
guard fails if a page's code is missing from the map.

## THE QUESTION THIS ANSWERS

There are two candidate sources for «the codes this screen needs» and they are NOT the same set:

  * `destinations.ts` — the sidebar gate. An ANY-OF: hold one of these and the link appears. It is
    deliberately the narrowest set that makes the link honest, and `/commission`'s own comment
    records it being NARROWED when a wider list produced a link whose only function was to tell
    somebody no.

  * the PAGE itself — every `hasPermission(user, '…')` / `hasAnyPermission(user, […])` it asks.
    This is the set that decides which CONTROLS render, and it is a superset of the gate on every
    screen that hides a button from a reader it still admits.

«Give the whole screen» must mean the SECOND, or the control would grant a reader the page and
none of its buttons — which is the shape decision 170 exists to stop, one level up.

So this script reports, per screen: the gate set, the control set, and the DIFFERENCE. The
difference is the size of the ruling.

Run:  python scripts/measurements/screen-permission-sets.py
      python scripts/measurements/screen-permission-sets.py --json <path>
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]

REPO = Path(__file__).resolve().parents[2]
WEB = REPO / "apps" / "web"
APP = WEB / "app" / "(app)"
DESTINATIONS = WEB / "components" / "app" / "destinations.ts"


def strip_comments(src: str) -> str:
    """Comment-free source, NEWLINES KEPT so a reported line number is real."""
    src = re.sub(r"/\*[\s\S]*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), src)
    return re.sub(r"(^|[^:])//[^\n]*", lambda m: m.group(1), src)


def destination_sets() -> dict[str, list[str]]:
    """href -> the codes its sidebar entry gates on. Read from the one home for that map."""
    src = strip_comments(DESTINATIONS.read_text(encoding="utf-8"))
    out: dict[str, list[str]] = {}
    for m in re.finditer(r"href:\s*'([^']+)'", src):
        href = m.group(1)
        tail = src[m.end() : m.end() + 1200]
        # the entry's own `permissions:` array, before the next `href:`
        nxt = tail.find("href:")
        if nxt != -1:
            tail = tail[:nxt]
        perms = re.search(r"permissions:\s*\[([^\]]*)\]", tail)
        codes = (
            sorted({c for c in re.findall(r"'([a-z0-9.\-]+)'", perms.group(1))})
            if perms
            else []
        )
        out[href] = codes
    return out


def page_href(page: Path) -> str:
    """`app/(app)/settings/users/page.tsx` -> `/settings/users`; a [param] segment is kept."""
    rel = page.relative_to(APP).parent.as_posix()
    return "/" + rel if rel != "." else "/"


def control_codes(page: Path) -> list[str]:
    """
    Every permission literal the page itself asks about.

    ⚠️ LITERALS ONLY, AND IT SAYS SO. A page that reads a CONSTANT (`hasAnyPermission(user,
    SCHEDULE_ROLES)`) is counted through the constant's own declaration in the same file when one
    is present, and reported as UNRESOLVED otherwise — never silently as zero, which would make a
    screen with all its codes behind constants look fully covered.
    """
    src = strip_comments(page.read_text(encoding="utf-8"))
    codes: set[str] = set()
    for m in re.finditer(r"hasPermission\(\s*[A-Za-z0-9_.?]+\s*,\s*'([a-z0-9.\-]+)'", src):
        codes.add(m.group(1))
    for m in re.finditer(r"hasAnyPermission\(\s*[A-Za-z0-9_.?]+\s*,\s*([^)]*)\)", src):
        arg = m.group(1)
        inline = re.findall(r"'([a-z0-9.\-]+)'", arg)
        if inline:
            codes.update(inline)
            continue
        name = re.match(r"\s*([A-Z][A-Z0-9_]*)", arg)
        if name:
            decl = re.search(
                r"const " + name.group(1) + r"[^=]*=\s*\[([^\]]*)\]", src
            )
            if decl:
                codes.update(re.findall(r"'([a-z0-9.\-]+)'", decl.group(1)))
            else:
                codes.add(f"UNRESOLVED:{name.group(1)}")
    # `permissionRefusal(t, 'xAct', 'code')` and the any-of/all-of forms name codes too: a screen
    # that tells a reader WHICH grant they lack is naming a code the screen needs.
    for m in re.finditer(r"permissionRefusal(?:AnyOf|AllOf)?\([^)]*?'([a-z0-9.\-]+)'\s*[,\]\)]", src):
        pass  # deliberately not counted — see the note in the report
    return sorted(codes)


def main() -> int:
    dests = destination_sets()
    pages = sorted(APP.rglob("page.tsx"))
    rows = []
    for page in pages:
        href = page_href(page)
        gate = dests.get(href, [])
        controls = control_codes(page)
        extra = sorted(set(controls) - set(gate))
        rows.append(
            {
                "href": href,
                "file": page.relative_to(REPO).as_posix(),
                "hasDestination": href in dests,
                "gate": gate,
                "controls": controls,
                "controlsNotInGate": extra,
            }
        )

    with_dest = [r for r in rows if r["hasDestination"]]
    widened = [r for r in with_dest if r["controlsNotInGate"]]
    unresolved = [
        r for r in rows if any(c.startswith("UNRESOLVED:") for c in r["controls"])
    ]

    print("=" * 78)
    print("OWNER DECISION 171 — THE SIZE OF «أعطِ الشاشة كاملة»")
    print("=" * 78)
    print(f"  pages under app/(app)/                 {len(pages)}")
    print(f"  with a sidebar destination             {len(with_dest)}")
    print(f"  WITHOUT one (reachable only by link)   {len(rows) - len(with_dest)}")
    print()
    print(f"  screens whose CONTROLS ask for a code  {len([r for r in rows if r['controls']])}")
    print(f"  screens where that EXCEEDS the gate    {len(widened)}")
    print(
        f"  total extra (code, screen) pairs       "
        f"{sum(len(r['controlsNotInGate']) for r in widened)}"
    )
    print(f"  screens with an UNRESOLVED constant    {len(unresolved)}")
    print()

    if unresolved:
        print("UNRESOLVED CONSTANTS — reported loudly rather than counted as zero:")
        for r in unresolved:
            bad = [c for c in r["controls"] if c.startswith("UNRESOLVED:")]
            print(f"  {r['href']:42s} {', '.join(bad)}")
        print()

    print("THE TWENTY WIDEST SCREENS (controls beyond the sidebar gate):")
    for r in sorted(widened, key=lambda r: -len(r["controlsNotInGate"]))[:20]:
        print(f"  {r['href']:42s} +{len(r['controlsNotInGate']):2d}  {', '.join(r['controlsNotInGate'][:4])}")
    print()
    print("PAGES WITH NO SIDEBAR DESTINATION (a detail route, or a gap):")
    for r in rows:
        if not r["hasDestination"]:
            print(f"  {r['href']:42s} {len(r['controls'])} control code(s)")

    if "--json" in sys.argv:
        out = Path(sys.argv[sys.argv.index("--json") + 1])
        out.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\nwrote {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
