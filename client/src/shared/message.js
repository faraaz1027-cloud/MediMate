import { createContext, useContext } from "react";

export const MessageContext = createContext(() => {});

// Use: const showMessage = useMessage(); showMessage("Note saved.");
export function useMessage() {
  return useContext(MessageContext);
}
