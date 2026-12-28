import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return (
    <div className="lm-app lm-loading-page" aria-live="polite" aria-busy="true">
      <div className="lm-loading-inner">
        <LoaderCircle className="lm-spinner" size={28} />
        <span>Loading LeadMarket…</span>
      </div>
    </div>
  );
}
