import { useCallback, useEffect, useState } from "react";
import { MessageContext } from "./message.js";

const MESSAGE_SECONDS = 5;

// Shows one short message after a save, then hides it.
// A message with a link stays until it is closed, so nobody has to rush.
export default function MessageProvider({ children }) {
  const [message, setMessage] = useState(null);

  const showMessage = useCallback((text, link = null) => {
    setMessage({ text, link });
  }, []);

  useEffect(() => {
    if (!message || message.link) return undefined;
    const timer = setTimeout(() => setMessage(null), MESSAGE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <MessageContext value={showMessage}>
      {children}
      <div className="message-area" role="status">
        {message && (
          <div className="message">
            <span>{message.text}</span>
            {message.link && (
              <>
                <a href={message.link.href} onClick={() => setMessage(null)}>
                  {message.link.label}
                </a>
                <button type="button" onClick={() => setMessage(null)}>
                  Not now
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </MessageContext>
  );
}
