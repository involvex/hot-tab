import { useEffect, useState, type MouseEvent } from "react";
import {
  hasPermission,
  requestPermission,
  type OptionalChromePermission,
} from "../lib/chrome-permissions";
import type { ChromeLink } from "../lib/chrome-links";
import { openUrlInSplit, supportsSplitView } from "../lib/split";

type Props = {
  title: string;
  permission: OptionalChromePermission;
  grantHint: string;
  emptyHint: string;
  load: () => Promise<ChromeLink[]>;
};

export function PermissionLinksWidget({
  title,
  permission,
  grantHint,
  emptyHint,
  load,
}: Props) {
  const [granted, setGranted] = useState<boolean | null>(null);
  const [links, setLinks] = useState<ChromeLink[]>([]);
  const [loading, setLoading] = useState(false);
  const [denied, setDenied] = useState(false);
  const splitAvailable = supportsSplitView();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await hasPermission(permission);
      if (cancelled) return;
      setGranted(ok);
      if (!ok) return;
      setLoading(true);
      const next = await load();
      if (cancelled) return;
      setLinks(next);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load, permission]);

  async function onGrant() {
    setDenied(false);
    const ok = await requestPermission(permission);
    setGranted(ok);
    if (!ok) {
      setDenied(true);
      return;
    }
    setLoading(true);
    setLinks(await load());
    setLoading(false);
  }

  async function onOpenSplit(event: MouseEvent, href: string) {
    event.preventDefault();
    event.stopPropagation();
    const opened = await openUrlInSplit(href);
    if (!opened) {
      window.location.assign(href);
    }
  }

  return (
    <section className="widget permission-links-widget">
      <header className="widget-header">
        <h2>{title}</h2>
      </header>

      {granted === null ? <p className="hint">Checking access…</p> : null}

      {granted === false ? (
        <div className="permission-cta">
          <p className="hint">{grantHint}</p>
          <button type="button" className="btn primary" onClick={() => void onGrant()}>
            Grant access
          </button>
          {denied ? (
            <p className="hint">Permission was not granted. You can try again anytime.</p>
          ) : null}
        </div>
      ) : null}

      {granted === true && loading ? <p className="hint">Loading…</p> : null}

      {granted === true && !loading && links.length === 0 ? (
        <p className="hint">{emptyHint}</p>
      ) : null}

      {granted === true && !loading && links.length > 0 ? (
        <div className="speed-dial-grid">
          {links.map((link) => (
            <a key={link.id} className="speed-dial-card" href={link.url}>
              <span className="speed-dial-title">{link.title}</span>
              <span className="speed-dial-host">{safeHost(link.url)}</span>
              {splitAvailable ? (
                <button
                  type="button"
                  className="speed-dial-split"
                  aria-label={`Open ${link.title} in split view`}
                  onClick={(event) => void onOpenSplit(event, link.url)}
                >
                  Split
                </button>
              ) : null}
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
