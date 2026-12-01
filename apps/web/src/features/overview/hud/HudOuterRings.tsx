const conduits = [
  "M308 214 C368 212 384 226 426 254",
  "M252 356 C306 350 326 364 384 368",
  "M238 492 C292 484 320 496 378 494",
  "M258 630 C306 616 334 624 402 628",
  "M1168 232 Q1196 188 1244 156"
];

/**
 * Authentic EndfieldHUD concentric watch rings & FX layers decoded from WatchSource textures:
 * ui_out_ring, ui_main_loop_bg, ui_mid_ring, ui_out1_ring, ui_triangle_fx, ui_plus_fx,
 * plus ribbon-bus connector cables linking the 4 left wing plates into the center bezel.
 */
export function HudOuterRings() {
  return (
    <div className="hud-rings-stage" aria-hidden="true">
      {/* Giant outer perimeter halo ring (ui_out_ring.png) */}
      <span className="hud-sprite hud-ring-out" />
      {/* Asymmetric thick dark watch bezel (ui_main_loop_bg.png) */}
      <span className="hud-sprite hud-ring-loop-bg" />
      {/* Segmented tactical tick ring surrounding center lens (ui_mid_ring.png) */}
      <span className="hud-sprite hud-ring-mid" />
      {/* Secondary inner technical ring (ui_out1_ring.png) */}
      <span className="hud-sprite hud-ring-out1" />
      {/* Left/Right inner curved rim accents (deco_inring01_1.png) */}
      <span className="hud-sprite hud-ring-in-left" />
      <span className="hud-sprite hud-ring-in-right" />
      {/* Floating tactical triangles (ui_triangle_fx.png) */}
      <span className="hud-sprite hud-fx-tri-top" />
      <span className="hud-sprite hud-fx-tri-right" />
      {/* Floating calibration crosshairs (ui_plus_fx.png) */}
      <span className="hud-sprite hud-fx-plus-tl" />
      <span className="hud-sprite hud-fx-plus-tr" />
      <span className="hud-sprite hud-fx-plus-br" />
      <span className="hud-sprite hud-fx-plus-bl" />

      {/* Parallel ribbon-bus connector cables */}
      <svg className="hud-rings" viewBox="0 0 1600 900" preserveAspectRatio="none" fill="none">
        <g stroke="#e4e2da" strokeWidth="1.5" opacity=".72">
          {conduits.map((d) =>
            [0, 3.2, 6.4, 9.6].map((dy) => <path key={d + dy} d={d} transform={`translate(0 ${dy})`} />)
          )}
        </g>
      </svg>
    </div>
  );
}
