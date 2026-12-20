import { ORDER_STATUS_FLOW, ORDER_STATUS_LABEL } from "@/lib/orderStatus";
import styles from "@/styles/orders.module.css";

type Props = {
  count: number;
  query: string;
  status: string;
};

export default function OrdersToolbar({
  count,
  query,
  status,
}: Props) {
  return (
    <form action="/commandes" method="get" className={styles.toolbar}>
      <span className="fw-bold" style={{ color: "var(--mf-orange-text)" }}>
        {count} commande{count > 1 ? "s" : ""}
      </span>

      <div className="d-flex align-items-center gap-2 ms-auto flex-wrap">
        <input
          type="search"
          className="form-control form-control-sm"
          placeholder="Rechercher une référence…"
          name="q"
          defaultValue={query}
          pattern="[a-zA-Z0-9\-]{1,24}"
          maxLength={24}
          style={{ minWidth: "200px", borderRadius: "10px" }}
          aria-label="Rechercher une commande par référence"
        />
        <select
          className="form-select form-select-sm"
          name="status"
          defaultValue={status}
          style={{ width: "auto", maxWidth: "100%", borderRadius: "10px" }}
          aria-label="Filtrer par statut"
        >
          <option value="">Tous les statuts</option>
          {ORDER_STATUS_FLOW.map((s) => (
            <option key={s} value={s}>
              {s === "shipped" ? "Expédiée ou prête à retirer"
                : s === "delivered" ? "Livrée ou retirée" : ORDER_STATUS_LABEL[s]}
            </option>
          ))}
          <option value="cancelled">{ORDER_STATUS_LABEL.cancelled}</option>
        </select>
        <button type="submit" className="btn btn-sm btn-outline-dark">Rechercher</button>
      </div>
    </form>
  );
}
