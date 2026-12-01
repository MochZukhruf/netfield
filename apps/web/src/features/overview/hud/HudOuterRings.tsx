const conduits = [
  "M308 214 C368 212 384 226 426 254",
  "M252 356 C306 350 326 364 384 368",
  "M238 492 C292 484 320 496 378 494",
  "M258 630 C306 616 334 624 402 628",
  "M1168 232 Q1196 188 1244 156"
];

export function HudOuterRings() {
  return (
    <svg className="hud-rings" viewBox="0 0 1600 900" preserveAspectRatio="none" fill="none" aria-hidden="true">
      {/* Outer perimeter faint halo */}
      <ellipse cx="800" cy="462" rx="760" ry="670" stroke="#f0efe7" strokeOpacity=".15" />
      {/* Center lens outer bezel ring */}
      <ellipse cx="800" cy="462" rx="420" ry="420" stroke="#141612" strokeWidth="28" />
      <ellipse cx="800" cy="462" rx="406" ry="406" stroke="#c8b048" strokeWidth="1.5" />
      <ellipse
        cx="800"
        cy="462"
        rx="413"
        ry="413"
        pathLength="1000"
        stroke="#ecebe4"
        strokeWidth="6"
        strokeDasharray="66 12 38 98 46 186 78 10 72 232 54 108"
        transform="rotate(-2 800 462)"
      />
      {/* Hollow yellow 12-o'clock pointer triangle */}
      <polygon points="800,56 788,76 812,76" fill="rgba(255,227,39,0.12)" stroke="#ffe327" strokeWidth="1.8" />
      {/* Parallel ribbon-bus connector wires linking left sectors into center bezel */}
      <g stroke="#e4e2da" strokeWidth="1.5" opacity=".72">
        {conduits.map((d) =>
          [0, 3.2, 6.4, 9.6].map((dy) => <path key={d + dy} d={d} transform={`translate(0 ${dy})`} />)
        )}
      </g>
      {/* Crisp '+' technical crosshairs */}
      <g stroke="#f0f0e7" strokeWidth="1.4" opacity=".8">
        <path d="m346 42 14 12m-6-18 3 20m-15-8 23-2M1182 508l12 10m-5-15 3 19m-14-8 23-2" />
      </g>
      <path d="m1222 574 15-34-6 46Z" stroke="#e5cc4e" strokeWidth="2" />
    </svg>
  );
}
