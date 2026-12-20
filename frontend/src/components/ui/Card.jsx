export function Card({ className = "", children, ...props }) {
  return (
    <div
      className={`winter-card rounded-[10px] border border-hairline bg-surface ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = "", children }) {
  return <div className={`border-b border-hairline px-5 py-4 ${className}`}>{children}</div>;
}

export function CardTitle({ as: Component = "h2", className = "", children }) {
  return (
    <Component className={`font-display text-base font-semibold text-ink ${className}`}>
      {children}
    </Component>
  );
}

export function CardDescription({ className = "", children }) {
  return <p className={`mt-1 text-sm text-ink-secondary ${className}`}>{children}</p>;
}

export function CardContent({ className = "", children }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}
