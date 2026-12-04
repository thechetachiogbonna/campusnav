import type { Metadata } from "next";
import CampusLanding from "@/components/campus-landing";

export const metadata: Metadata = {
  title: "CampusNav ESUT | Find your way around campus",
  description:
    "Find lecture halls, faculties, and campus destinations at Enugu State University of Science and Technology.",
};

export default function HomePage() {
  return <CampusLanding />;
}
