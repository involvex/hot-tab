import { openGoogleKeep } from "../lib/google-keep";
import { supportsSplitView } from "../lib/split";

export function GoogleKeepWidget() {
  const splitAvailable = supportsSplitView();

  return (
    <section className="widget google-keep-widget">
      <header className="widget-header">
        <h2>Google Keep</h2>
      </header>
      <div className="google-keep-body">
        <p className="google-keep-copy">
          Keep blocks embedding in other pages. Open it from here — notes stay in Keep, not in Hot
          Tab.
        </p>
        <div className="google-keep-actions">
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              void openGoogleKeep("tab");
            }}
          >
            Open Google Keep
          </button>
          {splitAvailable ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                void openGoogleKeep("split");
              }}
            >
              Open in split
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
