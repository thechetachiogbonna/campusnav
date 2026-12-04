const symbols: Record<string, string> = {
  search: "search",
  mic: "mic",
  tune: "tune",
  home: "home",
  work: "work",
  more: "more_horiz",
  school: "school",
  library: "menu_book",
  devices: "devices",
  food: "restaurant",
  cafe: "local_cafe",
  explore: "explore",
  near: "my_location",
  plus: "add",
  minus: "remove",
  bookmark: "bookmark_border",
  calendar: "calendar_month",
  person: "person",
  history: "history",
  bell: "notifications",
  walk: "directions_walk",
  turn: "turn_right",
  turnLeft: "turn_left",
  turnRight: "turn_right",
  uTurnLeft: "u_turn_left",
  straight: "straight",
  volumeUp: "volume_up",
  volumeOff: "volume_off",
  map: "map",
  info: "info",
  place: "location_on",
  addCircle: "add_circle_outline",
  wrench: "build",
  accessibility: "accessible",
  notification: "notifications",
  layers: "layers",
  back: "arrow_back",
  close: "close",
  car: "directions_car",
  bicycle: "directions_bike",
  transit: "directions_bus",
  swap: "swap_vert",
  wifi: "wifi",
  wifiOff: "wifi_off",
  refresh: "refresh",
  download: "download",
  sync: "sync",
  arrowRight: "chevron_right",
  edit: "edit",
  moon: "dark_mode",
  security: "shield",
  help: "help",
  logout: "logout",
  navigation: "near_me",
};

export default function Icon({
  name,
  size = 24,
  className = "",
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-rounded ${className}`.trim()}
      style={{ fontSize: size }}
    >
      {symbols[name] ?? symbols.info}
    </span>
  );
}
