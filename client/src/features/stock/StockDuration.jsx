// A3: how long the stock lasts. The server compares it with the planned doses.
import { formatDateTime } from "../../shared/dates.js";

export default function StockDuration({ stock }) {
  return <p className="text">{describeDuration(stock)}</p>;
}

function describeDuration(stock) {
  const doses = stock.coverageCalculation;
  if (stock.coverageStatus === "covers_remaining_course") {
    const { scheduledDoses } = doses;
    return scheduledDoses === 1
      ? "Enough for the last planned dose."
      : `Enough for all ${scheduledDoses} planned doses.`;
  }
  if (stock.coverageStatus === "first_uncovered") {
    const runsOutAt = formatDateTime(stock.firstUncoveredAtUTC);
    return `Enough for ${doses.coveredDoses} of ${doses.scheduledDoses} planned doses. It runs out before the dose on ${runsOutAt}.`;
  }
  if (stock.stockSyncStatus === "needs_review") {
    return "Check the doses below to see how long this lasts.";
  }
  return "There are no planned doses to compare with.";
}
