const sections = [
  { id: "add-an-endpoint", title: "Add an endpoint" },
  {
    id: "events",
    title: "Events",
    children: [{ id: "event-body", title: "Event body" }],
  },
  { id: "check-the-signature", title: "Check the signature" },
  {
    id: "reply-in-time",
    title: "Reply in time",
    children: [{ id: "retries", title: "Retries" }],
  },
  { id: "send-a-test-event", title: "Send a test event" },
];

export function Toc() {
  return (
    <nav className="toc" aria-label="On this page">
      <p className="toc-title">On this page</p>
      <ul className="toc-list">
        {sections.map(({ id, title, children }, i) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={`toc-link${i === 0 ? " active" : ""}`}
            >
              {title}
            </a>
            {children && (
              <ul className="toc-list">
                {children.map((child) => (
                  <li key={child.id}>
                    <a href={`#${child.id}`} className="toc-link">
                      {child.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
