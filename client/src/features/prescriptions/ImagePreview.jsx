// A1: the chosen photo, beside the form, so the two are easy to compare.
// It is shown from the device. It was never uploaded.
import { useEffect, useRef } from "react";

export default function ImagePreview({ file }) {
  const image = useRef(null);

  useEffect(() => {
    const address = URL.createObjectURL(file);
    image.current.src = address;
    return () => URL.revokeObjectURL(address);
  }, [file]);

  return (
    <figure className="card image-preview">
      <figcaption className="section-title">Your photo</figcaption>
      <img ref={image} alt="The prescription you chose" />
    </figure>
  );
}
