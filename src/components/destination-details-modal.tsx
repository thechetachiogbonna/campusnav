"use client";

import Icon from "@/components/icon";
import type { Destination } from "@/lib/campus-data";

export default function DestinationDetailsModal({
  destination,
  onClose,
  onGetDirections,
}: {
  destination: Destination;
  onClose: () => void;
  onGetDirections: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="details-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="details-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button className="modal-close" aria-label="Close details" onClick={onClose}>×</button>
        <span className="modal-kicker">CAMPUS DESTINATION</span>
        <h2 id="details-title">{destination.name}</h2>
        <p>{destination.subtitle}</p>
        <div className="modal-facts">
          <span>
            <Icon name="place" size={19} />
            {destination.pointNumber === null
              ? "Map selection"
              : `Survey point #${destination.pointNumber}`}
          </span>
          {destination.accuracyMeters !== null && (
            <span>GPS accuracy ±{destination.accuracyMeters.toFixed(1)} m</span>
          )}
          {destination.elevationMeters !== null && (
            <span>Elevation {destination.elevationMeters.toFixed(1)} m</span>
          )}
          <span>{destination.status}</span>
        </div>
        <button className="directions-button modal-directions" onClick={onGetDirections}>
          Get directions
        </button>
      </section>
    </div>
  );
}
