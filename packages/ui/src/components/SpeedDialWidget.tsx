import { useState, type FormEvent, type MouseEvent } from "react";
import { createId, type SpeedDialLink } from "../lib/settings";
import { openUrlInSplit, supportsSplitView } from "../lib/split";

type Props = {
  links: SpeedDialLink[];
  onChange: (links: SpeedDialLink[]) => void;
};

export function SpeedDialWidget({ links, onChange }: Props) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const splitAvailable = supportsSplitView();

  function onAdd(event: FormEvent) {
    event.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return;

    let normalized = trimmedUrl;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }

    onChange([
      ...links,
      {
        id: createId("link"),
        title: title.trim() || normalized,
        url: normalized,
      },
    ]);
    setTitle("");
    setUrl("");
  }

  function removeLink(id: string) {
    onChange(links.filter((link) => link.id !== id));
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
    <section className="widget speed-dial-widget">
      <header className="widget-header">
        <h2>Speed dial</h2>
      </header>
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
            <button
              type="button"
              className="speed-dial-remove"
              aria-label={`Remove ${link.title}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                removeLink(link.id);
              }}
            >
              ×
            </button>
          </a>
        ))}
      </div>
      <form className="inline-form" onSubmit={onAdd}>
        <input
          type="text"
          placeholder="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <input
          type="url"
          placeholder="https://…"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          required
        />
        <button type="submit" className="btn">
          Add
        </button>
      </form>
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
