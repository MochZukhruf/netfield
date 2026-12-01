const conduits = [
  "M306 205 C387 202 396 217 446 250",
  "M242 350 C303 344 316 361 379 365",
  "M229 485 C283 475 309 489 367 485",
  "M251 636 C294 618 316 629 395 632",
  "M1180 204 Q1195 158 1266 121"
];

export function HudOuterRings() {
  return (
    <svg className="hud-rings" viewBox="0 0 1600 860" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <ellipse cx="815" cy="416" rx="816" ry="744" stroke="#f0efe7" strokeOpacity=".17" />
      <ellipse cx="813" cy="423" rx="471" ry="459" stroke="#141612" strokeWidth="34"/>
      <ellipse cx="813" cy="423" rx="456" ry="450" stroke="#ae8f35" strokeWidth="1.5"/>
      <ellipse cx="813" cy="423" rx="463" ry="454" pathLength="1000" stroke="#e6e4dd" strokeWidth="7"
        strokeDasharray="66 10 36 100 45 190 76 9 72 237 54 105" transform="rotate(-2 813 423)"/>
      <g stroke="#e2e0d8" strokeWidth="1.6" opacity=".72">
        {conduits.map((d) => [0, 3, 6, 9].map((dy) => <path key={d + dy} d={d} transform={`translate(0 ${dy})`} />))}
      </g>
      <g stroke="#f0f0e7" strokeWidth="1.4">
        <path d="m342 25 14 12m-6-18 3 20m-15-8 23-2M1164 507l12 10m-5-15 3 19m-14-8 23-2"/>
      </g>
      <path d="m1251 560 16-36-6 48Z" stroke="#e5cc4e" strokeWidth="2"/>
    </svg>
  );
}
