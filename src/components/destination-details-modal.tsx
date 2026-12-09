"use client";

import Icon from "@/components/icon";
import {
  categories,
  getDestinationDisplaySubtitle,
  isSurveyDestination,
  type Destination,
} from "@/lib/campus-data";

export default function DestinationDetailsModal({
  destination,
  onClose,
  onGetDirections,
}: {
  destination: Destination;
  onClose: () => void;
  onGetDirections: () => void;
}) {
  const isSurvey = isSurveyDestination(destination);
  const subtitle = getDestinationDisplaySubtitle(destination);
  const categoryLabel = categories.find(
    (category) => category.id === destination.category,
  )?.label;
  const destinationType =
    categoryLabel ??
    (!isSurvey && destination.pointNumber === null && !destination.id.startsWith("osm-") ? "Map selection" : null);
  const hasAdditionalFacts =
    !isSurvey &&
    (destination.accuracyMeters !== null ||
      destination.elevationMeters !== null ||
      Boolean(destination.status));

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
        <span className="modal-kicker">{destination.id.startsWith("osm-") ? "OPENSTREETMAP PLACE" : "CAMPUS DESTINATION"}</span>
        <h2 id="details-title">{destination.name}</h2>
        {subtitle && <p>{subtitle}</p>}
        {(destinationType || hasAdditionalFacts) && (
          <div className="modal-facts">
            {destinationType && (
              <span>
                <Icon name="place" size={19} />
                {destinationType}
              </span>
            )}
            {!isSurvey && destination.accuracyMeters !== null && (
              <span>GPS accuracy ±{destination.accuracyMeters.toFixed(1)} m</span>
            )}
            {!isSurvey && destination.elevationMeters !== null && (
              <span>Elevation {destination.elevationMeters.toFixed(1)} m</span>
            )}
            {!isSurvey && destination.status && <span>{destination.status}</span>}
          </div>
        )}
        <button className="directions-button modal-directions" onClick={onGetDirections}>
          Get directions
        </button>
      </section>
    </div>
  );
}
