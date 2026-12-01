# ADR-0002: Local Spatial Motion Engine Architecture

- **Status:** Accepted (M0/M1 baseline)
- **Date:** 2026-12-01
- **Requirements:** `FR-06`, `UI-02`..`UI-10`, `UI-13`, `NFR-06`, `NFR-07`

## Context

AEGIS provides an original Endfield-inspired industrial HUD with subtle cursor-driven and hardware-orientation-driven depth parallax, while remaining a high-precision analytical SOC console where tables, forms, dialogs, and keyboard focus must stay rock-solid.

## Decision

1. Isolate the motion engine completely from React state updates per frame (`MotionController` writes CSS custom properties `--spatial-rx`, `--spatial-ry`, `--spatial-tx`, `--spatial-ty` directly to the `SpatialStage` DOM element).
2. Run a **single shared `requestAnimationFrame` loop** only while actively moving; stop the loop once smoothed values settle within epsilon (`0.002`) or when `document.hidden` becomes `true` (`UI-10`).
3. Normalize pointer coordinates relative to a stable viewport/stage rectangle (never the rotated element) and ignore `pointerType === 'touch'` so touch scrolling never causes accidental tilt (`UI-02`).
4. Derive relative device orientation via **3D rotation matrices** (converting Z-X'-Y'' Euler angles `alpha, beta, gamma` into rotation matrices, applying screen orientation correction, and computing `R_rel = R_neutral^T * R_current`) to avoid naive angle wrap-around glitches (`UI-04`).
5. Trigger `DeviceOrientationEvent.requestPermission()` strictly from an explicit user click, with a bounded timeout fallback if no valid sensor events arrive (`UI-03`).
6. Keep all analytical tables, forms, drawers, and modals inside `FlatWorkspace` / `ScreenSpaceOverlay` outside `preserve-3d` transforms (`UI-08`), respect `prefers-reduced-motion` (`UI-09`), and never transmit or log motion data (`UI-13`).

## Consequences

- **Positive:** Zero React rerenders on sensor/pointer samples; predictable 2D click targets and keyboard accessibility in analyst workflows; strict privacy.
- **Verification constraint:** Simulated browser orientation tests validate math and fallback logic in CI, but **physical iPad Safari/PWA verification remains an explicit hardware gate (`PENDING HARDWARE TEST`)** until tested on an actual device.
