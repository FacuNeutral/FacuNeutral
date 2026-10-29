# Possible issue: recurring GPU utilization spikes

Recorded on 2026-10-29. Status: observed; no confirmed cyclic rendering regression or complete fix.

- **Report:** GPU usage rises by roughly 30 percentage points before the first minute, recovers about a minute later and repeats across browsers. The user clarified that the highlighted metric was GPU usage, not CPU.
- **Evidence:** Four 150-second Chromium captures on a GTX 970 maintained approximately 70 FPS without reproducing a cyclic CPU increase. In one capture, P0 averaged 21% GPU usage at 61.5 W with VRAM clocked at 3505 MHz; P5 averaged 39% at 33.2 W with VRAM at 810 MHz. Hardware readings cover the entire device, including other applications.
- **Working hypothesis:** Automatic GPU power-state and clock changes explain the observed utilization cycle. This correlation does not rule out another performance issue; a higher utilization percentage alone does not establish increased rendering work.
- **Changes made:** Isolated the elapsed-time clock from the debug panel's parent renders; moved GPU result polling to the 500 ms telemetry cadence and skipped queries with no pending results. Added power state, GPU/VRAM clocks and watts to the panel and exported hardware samples. These changes reduce diagnostic overhead; they do not eliminate power-state oscillation.
- **If it recurs:** Capture several complete cycles with `scripts/canvas-performance.mjs`, correlate `debugElapsedMs` with FPS, CPU/GPU frame times, p95, stalls, resource counts and hardware clocks/power. Compare matching scene, settings and renderer. Investigate further if frame times, stalls or resources grow independently of power-state changes; do not mark the issue fixed solely because the GPU percentage falls.

Local evidence is under `canvas/.canvas-test/performance/`: `cycle-before.json`, `cycle-after.json`, `cycle-profile.json` and `cycle-profile-after.json`. These ignored artifacts may be absent in another checkout; repeat the captures when needed.
