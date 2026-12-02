import React, { useState, useEffect, useCallback } from 'react';
import { fetchReportById } from '../../services/reportService';
import ReportVoteControls from '../Map/ReportVoteControls';
import './IssueDetailsModal.css';

function formatIssueDate(dateStr) {
  if (!dateStr) return 'Recently';
  try {
    const d = new Date(dateStr);
    return isNaN(d.getTime())
      ? dateStr
      : d.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
  } catch {
    return dateStr;
  }
}

/**
 * IssueDetailsModal
 * Clean, interactive modal for inspecting a civic issue report opened from Notifications.
 * Unmounts cleanly on close, supports Escape + backdrop dismissal, and cleans up all listeners.
 */
export default function IssueDetailsModal({
  isOpen,
  reportId,
  onClose,
  onViewOnMap,
  onReportUpdated,
  returnToNotifications = true,
}) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleClose = useCallback(() => {
    if (onClose) {
      onClose({ returnToNotifications });
    }
  }, [onClose, returnToNotifications]);

  // Fetch fresh issue data from MongoDB when opened or when reportId changes
  useEffect(() => {
    if (!isOpen || !reportId) {
      setReport(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchReportById(reportId)
      .then((data) => {
        if (!cancelled) {
          setReport(data || null);
          if (!data) {
            setError('Issue report could not be found.');
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || 'Failed to load issue details.');
          setReport(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, reportId]);

  // Escape key closes modal and cleans up listener immediately on unmount/close
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleClose]);

  if (!isOpen || !reportId) return null;

  const isResolved = (report?.status || '').toLowerCase() === 'resolved';
  const coords = report?.location?.coordinates;
  const hasCoords = Array.isArray(coords) && coords.length === 2;

  return (
    <div
      className="up-issue-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="up-issue-modal-title"
    >
      <div className="up-issue-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="up-issue-modal-header">
          <div className="up-issue-modal-header-left">
            <span className="up-issue-modal-chip">Civic Issue Report</span>
            {report && (
              <span className={`up-issue-status-pill ${isResolved ? 'resolved' : 'active'}`}>
                {isResolved ? 'Resolved' : 'Active'}
              </span>
            )}
          </div>
          <button
            type="button"
            className="up-issue-modal-close"
            onClick={handleClose}
            aria-label="Close issue details"
            title="Close (Esc)"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="up-issue-modal-body">
          {loading ? (
            <div className="up-issue-modal-state">
              <div className="up-issue-spinner" />
              <span>Loading issue details...</span>
            </div>
          ) : error ? (
            <div className="up-issue-modal-state up-issue-modal-state--error">
              <p>{error}</p>
            </div>
          ) : report ? (
            <>
              <h2 id="up-issue-modal-title" className="up-issue-modal-title">
                {report.title}
              </h2>

              <div className="up-issue-modal-meta-grid">
                <div className="up-issue-meta-item">
                  <span className="up-issue-meta-label">Category</span>
                  <span className="up-issue-meta-val">{report.category || 'General'}</span>
                </div>
                <div className="up-issue-meta-item">
                  <span className="up-issue-meta-label">Reported</span>
                  <span className="up-issue-meta-val">{formatIssueDate(report.createdAt)}</span>
                </div>
                {hasCoords && (
                  <div className="up-issue-meta-item">
                    <span className="up-issue-meta-label">Coordinates</span>
                    <span className="up-issue-meta-val">
                      {coords[1].toFixed(5)}° N, {coords[0].toFixed(5)}° E
                    </span>
                  </div>
                )}
              </div>

              <div className="up-issue-modal-section">
                <h4 className="up-issue-section-label">Description</h4>
                <p className="up-issue-modal-desc">{report.description}</p>
              </div>

              <div className="up-issue-modal-section">
                <h4 className="up-issue-section-label">Community Verification</h4>
                <ReportVoteControls
                  report={report}
                  onVoteSuccess={(updated) => {
                    setReport(updated);
                    if (onReportUpdated) onReportUpdated(updated);
                  }}
                />
              </div>

              {Array.isArray(report.images) && report.images.length > 0 && (
                <div className="up-issue-modal-section">
                  <h4 className="up-issue-section-label">Evidence Photos</h4>
                  <div className="up-issue-images-grid">
                    {report.images.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`Issue evidence ${idx + 1}`}
                        className="up-issue-evidence-img"
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="up-issue-modal-footer">
          {report && onViewOnMap && hasCoords && (
            <button
              type="button"
              className="up-btn up-btn--secondary"
              onClick={() => onViewOnMap(report)}
            >
              Center on Map
            </button>
          )}
          <button
            type="button"
            className="up-btn up-btn--primary"
            onClick={handleClose}
          >
            {returnToNotifications ? 'Back to Notifications' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
