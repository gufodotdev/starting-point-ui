export function Suggestions({
  className,
  greeting,
  items,
}: {
  className?: string;
  greeting?: boolean;
  items: string[];
}) {
  return (
    <div
      className={`flex flex-wrap gap-2${className ? ` ${className}` : ""}`}
      data-suggestions={greeting ? undefined : ""}
    >
      {items.map((item) => (
        <button key={item} type="button" className="btn btn-outline btn-sm">
          {item}
        </button>
      ))}
    </div>
  );
}
