"use client";

import type { Destination } from "@/lib/campus-data";

type AdminSurveyPointsProps = {
  points: Destination[];
  selectedId: string | null;
  isLoading: boolean;
  error: Error | undefined;
  onSelect: (point: Destination) => void;
  onRetry: () => void;
};

export default function AdminSurveyPoints({
  points,
  selectedId,
  isLoading,
  error,
  onSelect,
  onRetry,
}: AdminSurveyPointsProps) {
  return (
    <section className="campusmapper-survey-section" aria-labelledby="survey-points-heading">
      <div className="campusmapper-section-heading">
        <div>
          <h2 id="survey-points-heading">Survey points</h2>
          <p>Field survey points shown on the student map. Select one to locate it.</p>
        </div>
        {!isLoading && !error && <span className="campusmapper-survey-count">{points.length} points</span>}
      </div>
      {isLoading ? (
        <p className="campusmapper-empty-state" role="status">Loading survey points…</p>
      ) : error ? (
        <div className="campusmapper-empty-state" role="alert">
          <p>Survey points could not be loaded.</p>
          <button className="campusmapper-text-button" type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : points.length === 0 ? (
        <p className="campusmapper-empty-state">No survey points are available.</p>
      ) : (
        <div className="campusmapper-record-list">
          {points.map((point) => (
            <button
              className={`campusmapper-record campusmapper-survey-record${selectedId === point.id ? " is-selected" : ""}`}
              key={point.id}
              type="button"
              aria-pressed={selectedId === point.id}
              onClick={() => onSelect(point)}
            >
              <span className="campusmapper-record-name">
                <strong>{point.name}</strong>
                <small>{point.pointNumber === null ? "Survey point" : `Point #${point.pointNumber}`} · {point.coordinates[0].toFixed(7)}, {point.coordinates[1].toFixed(7)}</small>
              </span>
              <span className="campusmapper-badge">{point.status}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
