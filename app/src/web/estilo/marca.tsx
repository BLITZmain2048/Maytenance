import { APP_NAME } from '../config.ts';

export function Logo({ grande = false }: { grande?: boolean }) {
  return (
    <span className={'logotipo' + (grande ? ' logotipo-grande' : '')}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M1 6 5 2h6l4 4v8H1Zm7-2.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 1 0 0-2.5ZM4 12.5h1.7V9.3L8 11.5l2.3-2.2v3.2H12V7.4h-2L8 9.3 6 7.4H4Z"
        />
      </svg>
      {APP_NAME}
    </span>
  );
}

export function MarcaAcceso() {
  return (
    <div className="marca-acceso">
      <Logo grande />
    </div>
  );
}
