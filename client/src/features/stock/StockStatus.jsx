// A3: how the stock of one medicine is doing, as a small coloured label.
import Badge from "../../shared/Badge.jsx";

export default function StockStatus({ stock }) {
  if (stock.itemStatus === "archived") return <Badge>Archived</Badge>;
  if (stock.balance === null) return <Badge>Not counted yet</Badge>;
  if (stock.lowStock) return <Badge tone="warning">Low stock</Badge>;
  return <Badge tone="good">In stock</Badge>;
}
