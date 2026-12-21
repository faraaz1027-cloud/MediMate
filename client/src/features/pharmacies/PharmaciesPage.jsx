// A4 Pharmacies. Owner: Sadat. Outside service: OpenStreetMap.
// Find pharmacies near a place, and keep one as the preferred pharmacy.
import { useState } from "react";
import FilterChips from "../../shared/FilterChips.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import MapCredit from "./MapCredit.jsx";
import PharmacyCard from "./PharmacyCard.jsx";
import PreferredPharmacy from "./PreferredPharmacy.jsx";
import SearchArea from "./SearchArea.jsx";

const filterOptions = [
  { value: "", label: "All" },
  { value: "phone", label: "With phone number" },
  { value: "openingHours", label: "With opening hours" },
];

export default function PharmaciesPage({ api, patientId, permissions }) {
  const base = `/patients/${patientId}`;
  const canRead = permissions.includes("stock.read");
  const canEdit = permissions.includes("stock.write");
  const showMessage = useMessage();
  const [searchPath, setSearchPath] = useState("");
  const preferred = useLoad(
    api,
    canRead ? base + "/pharmacy-preferences" : null,
  );
  const results = useLoad(api, searchPath || null);
  const { save, isSaving, error } = useSave(api);

  function search(area) {
    const path = `${base}/pharmacies?${new URLSearchParams(area)}`;
    // The same search again: ask the map service once more.
    if (path === searchPath) results.reload();
    else setSearchPath(path);
  }

  async function setAsPreferred(pharmacy) {
    const saved = await save("POST", base + "/pharmacy-preferences", {
      externalPlaceKey: pharmacy.externalPlaceKey,
      selectionToken: pharmacy.selectionToken,
      expectedRevision: preferred.data?.revision ?? null,
    });
    if (!saved) return;
    showMessage(`${pharmacy.name} is your preferred pharmacy.`);
    preferred.reload();
  }

  if (!canRead) {
    return <p className="text">You cannot search for pharmacies.</p>;
  }
  return (
    <div className="stack">
      {preferred.error && (
        <LoadError error={preferred.error} onRetry={preferred.reload} />
      )}
      {preferred.data && <PreferredPharmacy preference={preferred.data} />}
      <SearchArea isSearching={results.isLoading} onSearch={search} />
      {error && <Notice>{error.message}</Notice>}

      {results.isLoading && (
        <>
          <p className="small">
            Searching the map. This can take up to 45 seconds.
          </p>
          <LoadingRows label="Searching for pharmacies" rows={4} />
        </>
      )}
      {results.error && (
        <LoadError error={results.error} onRetry={results.reload} />
      )}
      {results.data && (
        <Results
          results={results.data}
          preferredKey={preferred.data?.externalPlaceKey}
          // Until this is loaded, it is not known what a new choice replaces.
          canChoose={canEdit && !preferred.isLoading && !preferred.error}
          isSaving={isSaving}
          onChoose={setAsPreferred}
        />
      )}
    </div>
  );
}

function Results({ results, preferredKey, canChoose, isSaving, onChoose }) {
  const [filter, setFilter] = useState("");
  const { listings, limited, retrievedAt } = results;
  const shown = filter ? listings.filter((one) => one[filter]) : listings;

  if (listings.length === 0) {
    return (
      <div className="empty">
        <p>No pharmacies on the map here. Try a larger distance.</p>
      </div>
    );
  }
  return (
    <section className="stack" aria-label="Pharmacies found">
      <div className="page-head">
        <p className="text" role="status">
          {shown.length === 1 ? "1 pharmacy" : `${shown.length} pharmacies`},
          nearest first
        </p>
        <FilterChips
          label="Show"
          options={filterOptions}
          value={filter}
          onChange={setFilter}
        />
      </div>
      {shown.length === 0 && (
        <p className="text">No pharmacy here lists this on the map.</p>
      )}
      <div className="card-grid">
        {shown.map((pharmacy) => (
          <PharmacyCard
            key={pharmacy.externalPlaceKey}
            pharmacy={pharmacy}
            isPreferred={pharmacy.externalPlaceKey === preferredKey}
            canChoose={canChoose}
            isSaving={isSaving}
            onChoose={() => onChoose(pharmacy)}
          />
        ))}
      </div>
      {limited && (
        <p className="small">
          These are the 20 nearest. Choose a smaller distance to see fewer.
        </p>
      )}
      <p className="small">
        The map does not show which medicines are available, so call first.
      </p>
      <MapCredit retrievedAt={retrievedAt} />
    </section>
  );
}
