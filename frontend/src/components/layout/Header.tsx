interface HeaderProps {
  title: string;
  description?: string;
}

export function Header({ title, description }: HeaderProps) {
  return (
    <div className="border-b border-border px-6 py-4 bg-surface/50 backdrop-blur-sm">
      <h1 className="text-text-primary font-semibold text-lg">{title}</h1>
      {description && (
        <p className="text-text-secondary text-sm mt-0.5">{description}</p>
      )}
    </div>
  );
}
