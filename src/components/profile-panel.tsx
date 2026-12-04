"use client";

import { useState } from "react";
import Link from "next/link";
import Icon from "@/components/icon";
import type { CampusAccount } from "@/lib/server/campus-auth";

type ProfilePanelProps = {
  account: CampusAccount | null;
  accountLoading: boolean;
  accountError: string | null;
  onOpenSaved: () => void;
  onOpenRecent: () => void;
  onOpenOffline: () => void;
  onLogout: () => void;
};

const campusLinks = [
  {
    title: "Saved places",
    description: "Your favourite campus locations",
    icon: "bookmark",
    action: "saved",
  },
  {
    title: "Recent destinations",
    description: "Places you recently searched",
    icon: "history",
    action: "recent",
  },
  {
    title: "Offline maps",
    description: "Download and manage campus data",
    icon: "download",
    action: "offline",
  },
] as const;

const preferences = [
  { title: "Notifications", icon: "notification" },
  { title: "Appearance", icon: "moon" },
  { title: "Accessibility", icon: "accessibility" },
  { title: "Navigation preferences", icon: "navigation" },
] as const;

const accountLinks = [
  { title: "Security and password", icon: "security" },
  { title: "Help and support", icon: "help" },
] as const;

const preferenceDescriptions: Record<string, string> = {
  "Edit profile": "Profile editing is not available in this app yet.",
  Notifications: "Manage CampusNav alerts and notification preferences.",
  Appearance: "Choose how CampusNav looks on your device.",
  Accessibility: "Adjust accessibility options for your campus experience.",
  "Navigation preferences": "Set your preferred way to travel around campus.",
  "Security and password": "Manage the security of your student account.",
  "Help and support": "Find help with CampusNav and your campus account.",
};

export default function ProfilePanel({
  account,
  accountLoading,
  accountError,
  onOpenSaved,
  onOpenRecent,
  onOpenOffline,
  onLogout,
}: ProfilePanelProps) {
  const [selectedPreference, setSelectedPreference] = useState<string | null>(
    null,
  );

  function openPreference(title: string) {
    setSelectedPreference((selected) => (selected === title ? null : title));
  }

  function openCampusLink(action: (typeof campusLinks)[number]["action"]) {
    if (action === "saved") onOpenSaved();
    if (action === "recent") onOpenRecent();
    if (action === "offline") onOpenOffline();
  }

  return (
    <section className="profile-screen" aria-label="My profile">
      <header className="profile-header">
        <div className="profile-brand">
          <Icon name="person" size={20} />
          <span>CampusNav</span>
          <button
            className="profile-notifications"
            aria-label="Notification preferences"
            onClick={() => openPreference("Notifications")}
          >
            <Icon name="notification" size={19} />
          </button>
        </div>
        <h1>My Profile</h1>
        <p>Manage your account and campus experience</p>
      </header>

      <div className="profile-content">
        <section className="profile-account" aria-label="CampusNav account">
          <div className="profile-avatar" aria-hidden="true">
            {account?.displayName.slice(0, 1).toUpperCase() ?? "V"}
          </div>
          <div className="profile-account-copy">
            <h2>{account?.displayName ?? (accountLoading ? "Checking account…" : "Visitor")}</h2>
            <p>{account?.email ?? (accountLoading ? " " : "Visitor access")}</p>
            {account && <span className="profile-status">Account active</span>}
          </div>
          {account && (
            <button
              className="profile-edit"
              aria-label="Edit profile"
              onClick={() => openPreference("Edit profile")}
            >
              <Icon name="edit" size={19} />
            </button>
          )}
        </section>
        {accountError && <p className="profile-row-detail" role="alert">{accountError}</p>}
        {!account && !accountLoading && (
          <div className="profile-auth-actions">
            <p>Sign in to keep your account details with you across devices.</p>
            <Link href="/login">Log in</Link>
            <Link href="/register">Create account</Link>
          </div>
        )}
        {selectedPreference === "Edit profile" && (
          <p className="profile-row-detail profile-edit-detail" role="status">
            {preferenceDescriptions["Edit profile"]}
          </p>
        )}

        <section className="profile-group" aria-labelledby="profile-campus-title">
          <h2 id="profile-campus-title">My Campus</h2>
          <div className="profile-rows">
            {campusLinks.map((item) => (
              <button
                className="profile-row profile-campus-row"
                key={item.title}
                onClick={() => openCampusLink(item.action)}
              >
                <Icon name={item.icon} size={20} />
                <span className="profile-row-copy">
                  <strong>{item.title}</strong>
                  <small>{item.description}</small>
                </span>
                <Icon name="arrowRight" size={19} />
              </button>
            ))}
          </div>
        </section>

        <section className="profile-group" aria-labelledby="profile-preferences-title">
          <h2 id="profile-preferences-title">Preferences</h2>
          <div className="profile-rows">
            {preferences.map((item) => (
              <div className="profile-row-wrap" key={item.title}>
                <button
                  className="profile-row"
                  aria-expanded={selectedPreference === item.title}
                  onClick={() => openPreference(item.title)}
                >
                  <Icon name={item.icon} size={20} />
                  <span className="profile-row-copy"><strong>{item.title}</strong></span>
                  <Icon name="arrowRight" size={19} />
                </button>
                {selectedPreference === item.title && (
                  <p className="profile-row-detail">{preferenceDescriptions[item.title]}</p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="profile-group profile-account-group" aria-labelledby="profile-account-title">
          <h2 id="profile-account-title">Account</h2>
          <div className="profile-rows">
            {accountLinks.map((item) => (
              <div className="profile-row-wrap" key={item.title}>
                <button
                  className="profile-row"
                  aria-expanded={selectedPreference === item.title}
                  onClick={() => openPreference(item.title)}
                >
                  <Icon name={item.icon} size={20} />
                  <span className="profile-row-copy"><strong>{item.title}</strong></span>
                  <Icon name="arrowRight" size={19} />
                </button>
                {selectedPreference === item.title && (
                  <p className="profile-row-detail">{preferenceDescriptions[item.title]}</p>
                )}
              </div>
            ))}
            <div className="profile-row-wrap">
              {account ? (
                <button
                  className="profile-row profile-logout"
                  onClick={() => {
                    setSelectedPreference(null);
                    onLogout();
                  }}
                >
                  <Icon name="logout" size={20} />
                  <span className="profile-row-copy"><strong>Log out</strong></span>
                </button>
              ) : (
                <p className="profile-row-detail">Your visitor preferences stay on this device.</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
