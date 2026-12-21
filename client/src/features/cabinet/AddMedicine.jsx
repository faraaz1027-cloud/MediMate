// B1: search RxNorm, check one result against the package, and add it.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useList } from "../../shared/useList.js";
import CheckMedicine from "./CheckMedicine.jsx";
import ManualMedicine from "./ManualMedicine.jsx";
import { explainUsName, readMedicineName } from "./medicineNames.js";

const formOptions = [
  { value: "", label: "All forms" },
  { value: "tablet", label: "Tablet" },
  { value: "capsule", label: "Capsule" },
  { value: "liquid", label: "Liquid" },
  { value: "suppository", label: "Suppository" },
];
const typeOptions = [
  { value: "", label: "Generic and brand" },
  { value: "generic", label: "Generic" },
  { value: "brand", label: "Brand" },
];

const getCandidates = (data) => data.candidates;

export default function AddMedicine({ api, patientId }) {
  const showMessage = useMessage();
  const [typedText, setTypedText] = useState("");
  const [searchText, setSearchText] = useState("");
  const [form, setForm] = useState("");
  const [type, setType] = useState("");
  const [chosenId, setChosenId] = useState(null);
  const [isManual, setIsManual] = useState(false);

  const base = `/patients/${patientId}`;
  const query = new URLSearchParams({ q: searchText });
  if (form) query.set("form", form);
  if (type) query.set("type", type);
  const results = useList(
    api,
    searchText ? `${base}/medicine-search?${query}` : null,
    getCandidates,
  );

  function search(event) {
    event.preventDefault();
    setSearchText(typedText.trim());
    setChosenId(null);
    setIsManual(false);
  }

  // A filter can hide the chosen medicine, so the choice starts again.
  function changeFilter(setFilter, value) {
    setFilter(value);
    setChosenId(null);
  }

  function showAdded(medicine) {
    const { title } = readMedicineName(medicine.displayName);
    const hasLabelSearch = medicine.entryType === "external";
    const labelLink = {
      label: "Find its label",
      href: pageLink("medicines", "label-info", medicine.id),
    };
    showMessage(
      `${title} was added to your cabinet.`,
      hasLabelSearch ? labelLink : null,
    );
    window.location.hash = pageLink("medicines", "cabinet");
  }

  const chosen = results.rows.find((one) => one.externalId === chosenId);
  const addPath = `${base}/cabinet-items`;

  return (
    <div className="stack">
      <a className="text-link" href={pageLink("medicines", "cabinet")}>
        <Icon name="chevron-left" size={18} />
        My cabinet
      </a>
      <h2 className="page-title">Add a medicine</h2>

      <form className="toolbar" onSubmit={search}>
        <label className="search-box">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Search for a medicine"
            placeholder="Generic name on the package, such as paracetamol"
            minLength={2}
            maxLength={100}
            required
            value={typedText}
            onChange={(event) => setTypedText(event.target.value)}
          />
        </label>
        <Button kind="go" icon="search" type="submit">
          Search
        </Button>
      </form>

      {searchText && (
        <div className="filters">
          <FilterChips
            label="Form"
            options={formOptions}
            value={form}
            onChange={(value) => changeFilter(setForm, value)}
          />
          <FilterChips
            label="Generic or brand"
            options={typeOptions}
            value={type}
            onChange={(value) => changeFilter(setType, value)}
          />
        </div>
      )}

      <div className="pick-and-check">
        <section className="stack" aria-label="Search results">
          <ResultList
            searchText={searchText}
            results={results}
            chosenId={chosenId}
            onChoose={(id) => {
              setChosenId(id);
              setIsManual(false);
            }}
          />
          <p className="small">
            Not listed?{" "}
            <Button kind="quiet" onClick={() => setIsManual(true)}>
              Add it yourself
            </Button>
          </p>
        </section>

        {isManual && (
          <ManualMedicine api={api} addPath={addPath} onAdded={showAdded} />
        )}
        {!isManual && chosen && (
          <CheckMedicine
            key={chosen.externalId}
            api={api}
            detailsPath={`${base}/medicine-search/${chosen.externalId}`}
            addPath={addPath}
            medicine={chosen}
            onAdded={showAdded}
          />
        )}
      </div>

      <AboutRxNorm />
    </div>
  );
}

function ResultList({ searchText, results, chosenId, onChoose }) {
  if (!searchText) {
    return (
      <p className="small">
        Search by the generic name printed on the package. Only the name you
        type is sent to the medicine list.
      </p>
    );
  }
  if (results.error) {
    return <LoadError error={results.error} onRetry={results.reload} />;
  }
  if (results.isLoading) return <LoadingRows label="Searching" rows={5} />;
  if (results.rows.length === 0) {
    const isHiddenByFilter = results.meta.totalBeforeFilters > 0;
    return (
      <Notice tone="warning" title={`No match for “${searchText}”`}>
        {isHiddenByFilter
          ? "Try another form, or show generic and brand together."
          : "This is a US list, so many local brands are missing. Try the generic name printed on the package, such as paracetamol."}
      </Notice>
    );
  }

  const { total, totalBeforeFilters } = results.meta;
  const nameExplanation = explainUsName(searchText);
  return (
    <>
      <p className="small" role="status">
        {total === totalBeforeFilters
          ? `${total} results`
          : `${total} of ${totalBeforeFilters} results`}
      </p>
      {nameExplanation && <Notice tone="info">{nameExplanation}</Notice>}
      <div className="choice-list" role="radiogroup" aria-label="Medicines">
        {results.rows.map((medicine) => {
          const { title, details } = readMedicineName(medicine.displayName);
          const isBrand = medicine.termType === "SBD";
          return (
            <label className="choice" key={medicine.externalId}>
              <input
                type="radio"
                name="medicine"
                checked={medicine.externalId === chosenId}
                onChange={() => onChoose(medicine.externalId)}
              />
              <span className="row-text">
                <strong>{title}</strong>
                <span>{details}</span>
              </span>
              <span className="choice-note">
                {isBrand ? "Brand" : "Generic"}
              </span>
            </label>
          );
        })}
      </div>
      {results.hasMore && (
        <Button isBusy={results.isLoadingMore} onClick={results.loadMore}>
          Show more results
        </Button>
      )}
    </>
  );
}

// The National Library of Medicine requires this notice.
function AboutRxNorm() {
  return (
    <p className="fine-print">
      This product uses publicly available data from the U.S. National Library
      of Medicine (NLM), National Institutes of Health, Department of Health and
      Human Services; NLM is not responsible for the product and does not
      endorse or recommend this or any other product.
    </p>
  );
}
