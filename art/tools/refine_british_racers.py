"""Compatibility entry point for rebuilding the two British racing aircraft."""
from rebuild_british_racers import build

if __name__ == "__main__":
    for aircraft in ("s6", "gloster6"):
        build(aircraft)
