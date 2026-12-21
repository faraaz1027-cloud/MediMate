import { useEffect, useId, useRef, useState } from "react";

// A form that shows which fields are wrong, above the form and at the field.
//
// Use it like <form>. `onSubmit` may return { error } from the server. When that
// error names fields, they are marked. With useSave, return getFailure().
export default function ValidatedForm({ onSubmit, children, ...props }) {
  const form = useRef(null);
  const id = useId();
  const [errors, setErrors] = useState([]);

  // Mark every wrong input, and move the focus to the first one.
  useEffect(() => {
    const marked = [];
    errors.forEach((error, index) => {
      const input = findInput(form.current, error.path);
      if (!input) return;
      const oldDescription = input.getAttribute("aria-describedby");
      const descriptions = [oldDescription, `${id}-${index}`].filter(Boolean);
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", descriptions.join(" "));
      marked.push({ input, oldDescription });
    });
    marked[0]?.input.focus();

    return () => {
      for (const { input, oldDescription } of marked) {
        input.removeAttribute("aria-invalid");
        if (oldDescription) {
          input.setAttribute("aria-describedby", oldDescription);
        } else {
          input.removeAttribute("aria-describedby");
        }
      }
    };
  }, [errors, id]);

  async function submit(event) {
    event.preventDefault();
    const emptyInputs = findEmptyInputs(event.currentTarget);
    if (emptyInputs.length > 0) {
      setErrors(
        emptyInputs.map((input) => ({
          path: input.name,
          message: "Fill in this field. Spaces are not enough.",
        })),
      );
      return;
    }
    setErrors([]);
    const result = await onSubmit(event);
    if (result?.error?.fields?.length) setErrors(result.error.fields);
  }

  return (
    <form
      {...props}
      ref={form}
      onInputCapture={() => {
        if (errors.length > 0) setErrors([]);
      }}
      onSubmit={submit}
    >
      {errors.length > 0 && (
        <div role="alert" className="alert">
          <p>Check these fields:</p>
          <ul>
            {errors.map((error, index) => (
              <li id={`${id}-${index}`} key={error.path + index}>
                {error.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {children}
    </form>
  );
}

// The server calls a field "title", or "instructions.0.title" inside a list.
function findInput(form, path) {
  const lastPart = path.split(".").at(-1);
  const input =
    form.elements.namedItem(path) || form.elements.namedItem(lastPart);
  return input?.setAttribute ? input : null;
}

// The browser stops empty required fields, but it accepts a few spaces.
function findEmptyInputs(form) {
  return [...form.elements].filter(
    (input) =>
      input.required &&
      input.type !== "password" &&
      typeof input.value === "string" &&
      !input.value.trim(),
  );
}
