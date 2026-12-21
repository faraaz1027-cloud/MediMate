// Grey placeholder rows, shown while a list loads.
export default function LoadingRows({ label = "Loading", rows = 3 }) {
  return (
    <div className="loading-rows" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div className="loading-row" key={index} />
      ))}
    </div>
  );
}
