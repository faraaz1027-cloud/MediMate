// A1: all versions, and a comparison of any two. Closed until someone asks.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import ShowMore from "../../shared/ShowMore.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { useLoad } from "../../shared/useLoad.js";
import ChangeList from "./ChangeList.jsx";
import MedicineLines from "./MedicineLines.jsx";

export default function VersionHistory({
  api,
  path,
  hasVersions,
  isOpenAtStart = false,
}) {
  if (!hasVersions) return null;
  return (
    <ShowMore
      label="View history"
      openLabel="Hide history"
      isOpenAtStart={isOpenAtStart}
    >
      <Versions api={api} path={path} />
    </ShowMore>
  );
}

function Versions({ api, path }) {
  const versions = useList(api, path + "/versions");

  if (versions.isLoading) return <LoadingRows label="Loading history" />;
  return (
    <div className="stack">
      {versions.error && (
        <LoadError error={versions.error} onRetry={versions.reload} />
      )}
      {versions.rows.map((version) => (
        <section
          className="card"
          key={version.id}
          aria-label={getVersionName(version)}
        >
          <div>
            <h3 className="section-title">{getVersionName(version)}</h3>
            <p className="small">
              {version.status === "confirmed"
                ? `Confirmed ${formatDateTime(version.confirmedAt)}`
                : "Draft"}
            </p>
          </div>
          <MedicineLines lines={version.instructions} />
          {version.reviewCorrections && (
            <p className="small">Corrected: {version.reviewCorrections}</p>
          )}
        </section>
      ))}
      {versions.hasMore && (
        <Button isBusy={versions.isLoadingMore} onClick={versions.loadMore}>
          Show more
        </Button>
      )}
      {versions.rows.length > 1 && (
        <CompareVersions api={api} path={path} versions={versions.rows} />
      )}
    </div>
  );
}

function CompareVersions({ api, path, versions }) {
  // The newest version is first in the list.
  const [toId, setToId] = useState(versions[0].id);
  const [fromId, setFromId] = useState(versions[1].id);
  const comparison = useLoad(
    api,
    `${path}/comparison?fromVersionId=${fromId}&toVersionId=${toId}`,
  );
  const options = versions.map((version) => (
    <option key={version.id} value={version.id}>
      {getVersionName(version)}
    </option>
  ));

  return (
    <section className="card" aria-label="Compare versions">
      <h3 className="section-title">Compare versions</h3>
      <div className="field-pair">
        <Field label="From">
          <select
            value={fromId}
            onChange={(event) => setFromId(event.target.value)}
          >
            {options}
          </select>
        </Field>
        <Field label="To">
          <select
            value={toId}
            onChange={(event) => setToId(event.target.value)}
          >
            {options}
          </select>
        </Field>
      </div>
      {comparison.isLoading && <LoadingRows label="Comparing" rows={1} />}
      {comparison.error && (
        <LoadError error={comparison.error} onRetry={comparison.reload} />
      )}
      {comparison.data && <ChangeList comparison={comparison.data} />}
    </section>
  );
}

function getVersionName(version) {
  return `Version ${version.versionNumber}`;
}
