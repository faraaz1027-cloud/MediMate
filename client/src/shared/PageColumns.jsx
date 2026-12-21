// A page in two parts: the main part on the left, and more on the right, so a
// wide screen has no empty half. On a smaller screen the right part goes below.
// Without `side`, the page is one column.
export default function PageColumns({ side, children }) {
  if (!side) return <div className="stack">{children}</div>;
  return (
    <div className="page-columns">
      <div className="stack">{children}</div>
      <div className="stack">{side}</div>
    </div>
  );
}
