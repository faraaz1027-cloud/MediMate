import { useEffect, useState } from "react";

// Reads the page from the web address. For example,
// "#/prescriptions/prescriptions/123/confirm" has the section and the page
// "prescriptions", the detail "123" and the option "confirm".
function readAddress() {
  return window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
}

export function usePageAddress() {
  const [address, setAddress] = useState(readAddress);

  useEffect(() => {
    const update = () => setAddress(readAddress());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  const [sectionId, pageId, detail, option] = address;
  return { sectionId, pageId, detail, option };
}
