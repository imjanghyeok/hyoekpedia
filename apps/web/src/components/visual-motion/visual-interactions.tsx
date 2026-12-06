import styles from "./visual-interactions.module.css";
export type VisualInteraction = {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  explanation: string;
};
export function InteractionTargets({
  items,
  selected,
  onSelect,
  panelId,
}: {
  items: VisualInteraction[];
  selected: number | null;
  onSelect: (index: number) => void;
  panelId: string;
}) {
  return (
    <div className={styles.targets}>
      {items.map((item, index) => (
        <button
          key={index}
          type="button"
          aria-label={`설명: ${item.label}`}
          aria-expanded={selected === index}
          aria-controls={panelId}
          style={{
            left: `${(item.x / 1080) * 100}%`,
            top: `${(item.y / 1920) * 100}%`,
            width: `${(item.width / 1080) * 100}%`,
            height: `${(item.height / 1920) * 100}%`,
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onSelect(index)}
        />
      ))}
    </div>
  );
}
export function InteractionText({
  items,
  selected,
  onClose,
  panelId,
}: {
  items: VisualInteraction[];
  selected: number | null;
  onClose: () => void;
  panelId: string;
}) {
  const active = selected === null ? undefined : items[selected];
  return (
    <div className={styles.explanations}>
      <div id={panelId} hidden={!active} role="status" className={styles.active}>
        {active && (
          <>
            <strong>{active.label}</strong>
            <p>{active.explanation}</p>
            <button type="button" aria-label="요소 설명 닫기" onClick={onClose}>
              닫기
            </button>
          </>
        )}
      </div>
      {!!items.length && (
        <details>
          <summary>요소별 설명</summary>
          <dl>
            {items.map((item, index) => (
              <div key={index}>
                <dt>{item.label}</dt>
                <dd>{item.explanation}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
