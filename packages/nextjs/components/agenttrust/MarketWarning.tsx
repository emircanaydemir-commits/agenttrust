export function MarketWarning({
  acknowledged,
  onAcknowledge,
}: {
  acknowledged: boolean;
  onAcknowledge: (acknowledged: boolean) => void;
}) {
  return (
    <div className="alert alert-warning flex flex-col items-start gap-2">
      <p>Market did not approve this analysis. Review its vote and rationale before continuing.</p>
      <label className="flex cursor-pointer items-center gap-2 font-medium">
        <input
          type="checkbox"
          className="checkbox checkbox-sm"
          checked={acknowledged}
          onChange={event => onAcknowledge(event.currentTarget.checked)}
        />
        I have read the Market warning
      </label>
    </div>
  );
}
