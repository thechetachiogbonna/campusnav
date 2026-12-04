"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNavigation from "@/components/bottom-navigation";
import ProfilePanel from "@/components/profile-panel";
import type { CampusAccount } from "@/lib/server/campus-auth";

function isCampusAccount(value: unknown): value is CampusAccount {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const account = value as Record<string, unknown>;
  return (
    typeof account.id === "string" &&
    typeof account.displayName === "string" &&
    typeof account.email === "string"
  );
}

function getApiError(body: unknown, fallback: string) {
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return fallback;
}

export default function ProfileRoute() {
  const router = useRouter();
  const [account, setAccount] = useState<CampusAccount | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountError, setAccountError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadAccount() {
      try {
        const response = await fetch("/api/auth/session", {
          cache: "no-store",
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (!response.ok) {
          throw new Error(getApiError(body, "Your account could not be checked."));
        }
        if (
          typeof body !== "object" ||
          body === null ||
          !("user" in body) ||
          (body.user !== null && !isCampusAccount(body.user))
        ) {
          throw new Error("Your account response has an invalid format.");
        }
        setAccount(body.user);
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        console.error("CampusNav account status could not be loaded.", error);
        setAccountError(
          error instanceof Error
            ? error.message
            : "Your account could not be checked.",
        );
      } finally {
        if (!controller.signal.aborted) setAccountLoading(false);
      }
    }

    void loadAccount();
    return () => controller.abort();
  }, []);

  function navigateTo(label: string) {
    if (label === "Explore") router.push("/explore");
    if (label === "Search") router.push("/explore?panel=search");
    if (label === "Saved") router.push("/explore?panel=saved");
  }

  function openExplorePanel(panel: "saved" | "search" | "offline") {
    router.push(`/explore?panel=${panel}`);
  }

  async function logOutAccount() {
    setAccountError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const body: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getApiError(body, "You could not be signed out."));
      }
      setAccount(null);
    } catch (error: unknown) {
      console.error("CampusNav account sign-out failed.", error);
      setAccountError(
        error instanceof Error
          ? error.message
          : "You could not be signed out. Please try again.",
      );
    }
  }

  return (
    <main className="app-shell profile-active">
      <ProfilePanel
        account={account}
        accountLoading={accountLoading}
        accountError={accountError}
        onOpenSaved={() => openExplorePanel("saved")}
        onOpenRecent={() => openExplorePanel("search")}
        onOpenOffline={() => openExplorePanel("offline")}
        onLogout={logOutAccount}
      />
      <BottomNavigation
        activeTab="Profile"
        sheetOpen={false}
        onNavigate={navigateTo}
      />
    </main>
  );
}
