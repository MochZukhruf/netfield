export function TacticalLensMap() {
  return (
    <div className="hud-terrain" role="img" aria-label="Synthetic lab topology tactical map">
      <svg className="hud-map-optics" viewBox="0 0 900 900" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="hud-beam" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#ffdc2e" stopOpacity="0"/><stop offset=".57" stopColor="#fff036" stopOpacity=".69"/><stop offset="1" stopColor="#fffa47"/>
          </linearGradient>
        </defs>
        <path d="M393 73 439 114 446 371 442 382Z" fill="url(#hud-beam)"/>
        <path d="m446 355 3 13 17 2-26 20Z" fill="#fff" stroke="#25271c" strokeWidth="2.2"/>
        <g transform="translate(644 466)" fill="none" stroke="#ffef65">
          <circle r="44" opacity=".50"/><circle r="13" strokeWidth="3"/><circle r="3.6" fill="#fff69b"/>
        </g>
        <g stroke="#efefe5" opacity=".55">
          <path d="M68 352h17m-8-9v18m690-90h16m-8-8v16M80 655h15m-8-8v16"/>
        </g>
      </svg>
      <span className="hud-map-label">AEGIS BASE</span>
    </div>
  );
}
