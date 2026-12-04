type Props = {
  value: string;
  onChange: (value: string) => void;
};

export function NotesWidget({ value, onChange }: Props) {
  return (
    <section className="widget notes-widget">
      <header className="widget-header">
        <h2>Notes</h2>
      </header>
      <textarea
        className="notes-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Jot something down…"
        rows={6}
      />
    </section>
  );
}
