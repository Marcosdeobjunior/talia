/** Cobre o mapa enquanto o desenho de um mundo novo não fica pronto. */
export function MapLoading({ children }: { children: string }) {
  return (
    <div className="wm-loading" role="status">
      <span aria-hidden="true" />
      {children}
    </div>
  );
}
