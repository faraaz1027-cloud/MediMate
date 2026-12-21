// A small coloured label. Tones: good, warning, problem, info.
export default function Badge({ tone = "info", children }) {
  return <span className={`badge-label badge-${tone}`}>{children}</span>;
}
