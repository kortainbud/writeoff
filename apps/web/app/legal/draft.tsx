/** Shown on every legal page until a solicitor has reviewed the text. */
export function DraftNotice() {
  return (
    <p className="draft">
      Draft for legal review. This text describes how Writeoff works today, but it has not yet been checked by a solicitor.
      Highlighted items are details still to be filled in.
    </p>
  );
}

export function Todo({ children }: { children: React.ReactNode }) {
  return <span className="todo">{children}</span>;
}
