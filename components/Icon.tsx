interface IconProps {
  /** Nombre del ícono en el sprite SVG (sin el prefijo 'icon-') */
  name: string;
  /** Tamaño en píxeles (ancho y alto) */
  size?: number;
  /** Clases de Tailwind para estilos adicionales (ej. colores, márgenes) */
  className?: string;
  /** Texto accesible. Si se provee, el SVG se vuelve visible para lectores de pantalla. */
  label?: string;
}

const ICON_ALIASES: Record<string, string> = {
  notes: 'edit',
  activity: 'chart',
};

export function Icon({ name, size = 16, className, label }: IconProps) {
  const resolvedName = ICON_ALIASES[name] ?? name;

  return (
    <svg
      width={size}
      height={size}
      className={className}
      aria-hidden={!label}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      <use href={`/icons.svg#icon-${resolvedName}`} />
    </svg>
  );
}