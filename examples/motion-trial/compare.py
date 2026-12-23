"""Read the published measurements locally. No network, browser or dependencies."""
import argparse
import csv
from pathlib import Path


def read(name):
    with Path(__file__).with_name(name).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def key(row):
    return tuple(row[k] for k in ("site", "arm", "delivery", "viewport"))


def check(runs, observations):
    grouped = {}
    for row in observations:
        steps = grouped.setdefault(key(row), [])
        if row["step"] in steps or int(row["frames"]) < 1:
            raise ValueError(f"Bad action sample in {key(row)}")
        if not 0 <= float(row["end_change_pct"]) <= float(row["peak_change_pct"]) <= 100:
            raise ValueError(f"Invalid pixel measurements for {key(row)}")
        if row["players_at_end"] and int(row["players_at_end"]) > int(row["advancing_players"]):
            raise ValueError(f"Invalid player counts for {key(row)}")
        steps.append(row["step"])
    if len(runs) != len(grouped) or len({key(r) for r in runs}) != len(grouped):
        raise ValueError("Session and action counts disagree")
    routes = {}
    for row in runs:
        site, arm, delivery, view = key(row)
        actions = grouped[key(row)]
        if len(actions) != int(row["steps"]) or actions != routes.setdefault((site, view), actions):
            raise ValueError(f"Unexpected action sequence in {key(row)}")
        expected = ("live",) if arm == "reference" else ("original", "variant")
        if delivery not in expected or view not in ("desktop", "mobile"):
            raise ValueError(f"Unknown delivery or viewport in {key(row)}")
        for width in ("desktop", "mobile"):
            if (site, "reference", "live", width) not in grouped:
                raise ValueError(f"No reference for {site} at {width}")
            for version in expected:
                if (site, arm, version, width) not in grouped:
                    raise ValueError(f"Incomplete delivery for {site} {arm}")
    return routes


def main():
    runs = read("sessions.csv")
    observations = read("observations.csv")
    routes = check(runs, observations)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", nargs="?", choices=sorted({k[0] for k in routes}))
    parser.add_argument("step", nargs="?")
    parser.add_argument("--viewport", choices=("desktop", "mobile"), default="desktop")
    parser.add_argument("--delivery", choices=("original", "variant", "both"), default="variant")
    args = parser.parse_args()
    if not args.site or not args.step:
        frames = sum(int(r["frames"]) for r in observations)
        print(f"{len(runs)} browser runs, {len(observations)} steps, {frames} samples")
        for (site, view), steps in routes.items():
            if view == args.viewport and (not args.site or site == args.site):
                print(site, " / ".join(steps))
        return
    if args.step not in routes[args.site, args.viewport]:
        parser.error("Choose one of " + ", ".join(routes[args.site, args.viewport]))
    rows = [r for r in observations if r["site"] == args.site and r["step"] == args.step
            and r["viewport"] == args.viewport and (args.delivery == "both" or r["delivery"] in ("live", args.delivery))]
    fields = [k for k in rows[0] if k not in ("site", "viewport", "step") and any(r[k] for r in rows)]
    widths = [max(len(r[k]) for r in rows + [{k: k}]) for k in fields]
    for row in [dict(zip(fields, fields))] + rows:
        print("  ".join((row[key] or "-").ljust(width) for key, width in zip(fields, widths)).rstrip())
    print("Rows from different trials use different packages or prompts. See method.md.")


if __name__ == "__main__":
    main()
