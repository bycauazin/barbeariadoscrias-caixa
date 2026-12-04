/**
 * Full-screen loading: a barber pole whose stripes turn. Same markup as the
 * static copy in index.html (shown before the bundle runs), whose <style>
 * holds the .boot-* rules.
 */
export function LoadingScreen({ label = "Carregando…" }) {
  return (
    <div className="boot" role="status">
      <div className="boot-pole" aria-hidden="true">
        <span className="boot-cap" />
        <span className="boot-glass" />
        <span className="boot-cap" />
      </div>
      <span className="boot-sr">{label}</span>
    </div>
  );
}
