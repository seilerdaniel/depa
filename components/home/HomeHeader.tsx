'use client';

export function HomeHeader({
  greeting,
  userName,
}: {
  greeting: string;
  userName?: string;
}) {
  return (
    <header className="mb-4">
      <h2 className="text-3xl font-bold tracking-tight text-ink">
        {greeting}
        {userName ? `, ${userName}` : ''} 👋
      </h2>
      <p className="mt-1 text-sm text-muted">
        Centro de mando de Depa — lo importante de hoy, sin ruido.
      </p>
    </header>
  );
}
