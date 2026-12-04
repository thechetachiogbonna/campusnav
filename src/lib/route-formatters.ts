export function formatRouteDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

export function formatRouteDistance(kilometers: number) {
  return kilometers < 1
    ? `${Math.round(kilometers * 1000)} m`
    : `${kilometers.toFixed(1)} km`;
}
