import { rally, rallyMarkPath, rallyWordmarkPaths } from "../lib/rally";

export function SledgeMark() {
  return (
    <svg aria-hidden="true" className="rally-mark" viewBox="0 0 100 100" width="28" height="28">
      <path d={rallyMarkPath} fill={rally.signal} />
    </svg>
  );
}

export function SledgeLogo() {
  return (
    <svg aria-hidden="true" className="rally-logo" viewBox="0 0 466 104" width="132" height="30">
      <path d={rallyMarkPath} transform="translate(0 2)" fill={rally.signal} />
      <g transform="translate(116 2) matrix(1 0 -.18 1 18 0)" fill="currentColor" fillRule="evenodd">
        {rallyWordmarkPaths.map(({ x, path }) => <path key={x} d={path} transform={`translate(${x} 0)`} />)}
      </g>
    </svg>
  );
}
