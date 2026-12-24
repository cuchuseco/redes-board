import { DEFAULT_STALE_DAYS, VERTICALS } from '@redes-board/shared';

export function App() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '48rem' }}>
      <h1>redes-board</h1>
      <p>Etapa 1 — Base y contrato configurados correctamente.</p>
      <ul>
        <li>Verticales: {VERTICALS.join(', ')}</li>
        <li>Alerta sin movimiento por defecto: {DEFAULT_STALE_DAYS} días</li>
      </ul>
    </main>
  );
}
