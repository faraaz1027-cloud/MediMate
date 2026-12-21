// Links to pages that people can read. The app itself uses other addresses of
// the same services, which only return raw data.

// RxNav, the website of the RxNorm medicine list.
export function rxNavLink(productId) {
  return (
    "https://mor.nlm.nih.gov/RxNav/search?searchBy=RXCUI&searchTerm=" +
    encodeURIComponent(productId)
  );
}

// DailyMed, the website with the official FDA labels.
export function dailyMedLink(labelSetId) {
  return (
    "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=" +
    encodeURIComponent(labelSetId)
  );
}
