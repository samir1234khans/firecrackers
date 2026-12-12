/** The app icon's eight gold rays, without the launcher tile behind them. */
export function BurstMark() {
  return <svg className="burst-mark" viewBox="30 30 132 132" fill="none" aria-hidden="true" focusable="false">
    <path stroke="currentColor" strokeWidth="4" strokeLinecap="round" d="M96 40v24m0 64v24M40 96h24m64 0h24M57 57l18 18m42 42 18 18M57 135l18-18m42-42 18-18"/>
    <g fill="currentColor">
      <circle cx="96" cy="96" r="7"/>
      <circle cx="76" cy="46" r="3"/><circle cx="146" cy="77" r="3"/>
      <circle cx="116" cy="145" r="3"/><circle cx="46" cy="116" r="3"/>
    </g>
  </svg>;
}
