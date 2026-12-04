import { useEffect, useState } from "react";

function formatParts(now: Date) {
  return {
    time: new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(now),
    date: new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(now),
  };
}

export function ClockWidget() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = formatParts(now);

  return (
    <section className="widget clock-widget">
      <p className="clock-time">{parts.time}</p>
      <p className="clock-date">{parts.date}</p>
    </section>
  );
}
