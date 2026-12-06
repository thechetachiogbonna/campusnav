"use client";

import Icon from "@/components/icon";

const navigationItems = [
  ["Explore", "explore"],
  ["Search", "search"],
  ["Saved", "bookmark"],
];

export default function BottomNavigation({
  activeTab,
  sheetOpen,
  onNavigate,
}: {
  activeTab: string;
  sheetOpen: boolean;
  onNavigate: (label: string) => void;
}) {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {navigationItems.map(([label, icon]) => (
        <button
          key={label}
          className={activeTab === label ? "nav-active" : ""}
          aria-label={label}
          aria-current={activeTab === label ? "page" : undefined}
          aria-expanded={label === "Explore" ? sheetOpen : undefined}
          onClick={() => onNavigate(label)}
        >
          <span className="nav-icon-wrap"><Icon name={icon} size={31} /></span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
