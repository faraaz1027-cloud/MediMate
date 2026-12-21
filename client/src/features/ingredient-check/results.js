// B3: the words and colours for each result.
// "No match" is blue, not green, because green would look like "safe".

export const results = {
  overlap: {
    label: "Same ingredient",
    tone: "problem",
    icon: "alert",
  },
  no_overlap_in_confirmed_ingredients: {
    label: "No match found",
    tone: "info",
  },
  insufficient_information: {
    label: "Not enough information",
    tone: "warning",
    icon: "alert",
  },
};

// "A", "A and B", or "A, B and C".
export function joinNames(names) {
  if (names.length < 2) return names.join("");
  return names.slice(0, -1).join(", ") + " and " + names.at(-1);
}
