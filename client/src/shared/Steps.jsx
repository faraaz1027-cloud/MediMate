// Shows where the person is in a task, for example "1 Upload, 2 Check, 3 Confirm".
// `current` is the number of the open step, counted from 1.
export default function Steps({ names, current }) {
  return (
    <ol className="steps" aria-label="Steps">
      {names.map((name, index) => {
        const number = index + 1;
        return (
          <li
            key={name}
            className={number < current ? "is-done" : undefined}
            aria-current={number === current ? "step" : undefined}
          >
            <span className="step-number">{number}</span>
            {name}
          </li>
        );
      })}
    </ol>
  );
}
