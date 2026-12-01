const conduits = [
  "M504 316 C528 318 544 328 564 342",
  "M422 482 C458 478 486 486 520 490",
  "M418 648 C454 644 482 648 520 644",
  "M470 792 C498 784 522 786 556 776",
  "M1370 302 Q1405 268 1448 242"
];

/**
 * Exact 1:1 1920x1080 MiddleDecoNode composition extracted from EndfieldHUD WatchPanel_PC scene.json:
 * - Giant outer ring (ui_out_ring) + 6 orbital dots (ui_out2_ring)
 * - Outer left/right architectural bracket arcs (DecoOut/Left & Right -> ui_main_menu_bg)
 * - Main shadow ring (ui_main_loop_bg) + warm amber hairline ring (YellowRing)
 * - Inner matrix dots (deco_04) + yellow inner arc lines (ui_out1_ring)
 * - 6 crisp white segmented inner bezel arcs (MiddleRing01 -> deco_inring01_1)
 * - Floating yellow perimeter triangles (ui_triangle_fx) + calibration '+' markers (ui_plus_fx)
 * - Technical ribbon-bus wires linking the 4 left wing plates into the watch bezel
 */
export function HudOuterRings() {
  return (
    <div className="hud-rings-stage" aria-hidden="true">
      {/* Giant outer perimeter circle (1638x1638 @ 1920x1080) */}
      <span className="hud-sprite hud-ring-out" />
      {/* 6 Orbital dots on outer circle (ui_out2_ring) */}
      <span className="hud-sprite hud-orbit-dot hud-orbit-1" />
      <span className="hud-sprite hud-orbit-dot hud-orbit-2" />
      <span className="hud-sprite hud-orbit-dot hud-orbit-3" />
      <span className="hud-sprite hud-orbit-dot hud-orbit-4" />
      <span className="hud-sprite hud-orbit-dot hud-orbit-5" />
      <span className="hud-sprite hud-orbit-dot hud-orbit-6" />

      {/* Giant Outer Geometric Bracket Arcs flanking Left & Right Wings (DecoOut -> ui_main_menu_bg) */}
      <span className="hud-sprite hud-deco-out-left" />
      <span className="hud-sprite hud-deco-out-right" />

      {/* Main Dark Loop Backdrop Ring (1312x1312 -> ui_main_loop_bg) */}
      <span className="hud-sprite hud-ring-loop-bg" />
      {/* Warm Gold Outer Hairline Ring (1024x1024 -> YellowRing) */}
      <span className="hud-sprite hud-ring-yellow" />
      {/* Subtle Radial Matrix Dots (905x905 -> deco_04) */}
      <span className="hud-sprite hud-ring-dots" />
      {/* Yellow Inner Accent Arcs (872x872 -> ui_out1_ring) */}
      <span className="hud-sprite hud-ring-out1-l" />
      <span className="hud-sprite hud-ring-out1-r" />
      {/* Segmented Tactical Tick Ring (ui_mid_ring) */}
      <span className="hud-sprite hud-ring-mid" />

      {/* 6 Crisp White Curved Rim Segments hugging Left & Right Sides of Lens (MiddleRing01) */}
      <span className="hud-sprite hud-inring-seg hud-inring-r1" />
      <span className="hud-sprite hud-inring-seg hud-inring-r2" />
      <span className="hud-sprite hud-inring-seg hud-inring-r3" />
      <span className="hud-sprite hud-inring-seg hud-inring-l1" />
      <span className="hud-sprite hud-inring-seg hud-inring-l2" />
      <span className="hud-sprite hud-inring-seg hud-inring-l3" />

      {/* Hollow Yellow Perimeter Triangles (TriagleNode -> ui_triangle_fx) */}
      <span className="hud-sprite hud-fx-tri-top" />
      <span className="hud-sprite hud-fx-tri-right" />

      {/* Crisp '+' Calibration Crosshairs (ui_plus_fx) */}
      <span className="hud-sprite hud-fx-plus-tl" />
      <span className="hud-sprite hud-fx-plus-tr" />
      <span className="hud-sprite hud-fx-plus-br" />
      <span className="hud-sprite hud-fx-plus-bl" />

      {/* Parallel Ribbon-Bus Technical Connector Wires (1920x1080 space) */}
      <svg className="hud-rings" viewBox="0 0 1920 1080" preserveAspectRatio="none" fill="none">
        <g stroke="#d8d7cf" strokeWidth="1.4" opacity=".68">
          {conduits.map((d) =>
            [0, 3.6, 7.2].map((dy) => <path key={d + dy} d={d} transform={`translate(0 ${dy})`} />)
          )}
        </g>
      </svg>
    </div>
  );
}
