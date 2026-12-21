import Button from "./Button.jsx";
import Notice from "./Notice.jsx";

// Shown when something could not be loaded. Always offers another try.
export default function LoadError({ error, onRetry }) {
  return (
    <Notice
      action={
        <Button kind="secondary" onClick={onRetry}>
          Try again
        </Button>
      }
    >
      {error.message}
    </Notice>
  );
}
