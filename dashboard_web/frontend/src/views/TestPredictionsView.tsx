import React, { useState, useEffect, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FilterX,
  RotateCcw,
  X,
} from 'lucide-react';
import { PredictionRow, PredictionsResponse } from '../types';
import './TestPredictionsView.css';

const DEFAULT_MODELS = [
  'Random Forest',
  '1D-CNN',
  'Majority baseline',
  'RR-only Logistic Regression',
];

const DEFAULT_CLASSES = ['N', 'S', 'V', 'F', 'Q'];

const DEFAULT_RECORDS = [
  '100', '103', '105', '111', '113', '117', '123', '200', '210', '212',
  '213', '214', '219', '221', '222', '228', '231', '232', '233', '234',
];

export const TestPredictionsView: React.FC = () => {
  const [model, setModel] = useState<string>('Random Forest');
  const [trueClass, setTrueClass] = useState<string>('');
  const [record, setRecord] = useState<string>('');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'correct' | 'incorrect'>('all');
  const [sortBy, setSortBy] = useState<string>('record');
  const [sortOrder, setSortOrder] = useState<string>('asc');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  const [data, setData] = useState<PredictionsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPredictions = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.append('model', model);
      if (trueClass) params.append('true_class', trueClass);
      if (record) params.append('record', record);
      params.append('limit', '1000');
      params.append('sort_by', sortBy);
      params.append('sort_order', sortOrder);

      const res = await fetch(`/api/phase2/predictions?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Failed to load predictions (HTTP ${res.status})`);
      }
      const json: PredictionsResponse = await res.json();
      setData(json);
      setPage(1);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPredictions();
  }, [model, trueClass, record, sortBy, sortOrder]);

  const handleResetFilters = () => {
    setModel('Random Forest');
    setTrueClass('');
    setRecord('');
    setOutcomeFilter('all');
    setSortBy('record');
    setSortOrder('asc');
    setPage(1);
  };

  // Filter by outcome (correct / incorrect) if selected
  const allRows: PredictionRow[] = data ? data.rows : [];
  const filteredRows = useMemo(() => {
    if (outcomeFilter === 'all') return allRows;
    return allRows.filter((r) => (outcomeFilter === 'correct' ? r.correct : !r.correct));
  }, [allRows, outcomeFilter]);

  // Client-side pagination
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const totalMatching = data ? data.total_matching : 0;

  const availableRecords = data && data.available_records.length > 0 ? data.available_records : DEFAULT_RECORDS;
  const availableClasses = data && data.available_classes.length > 0 ? data.available_classes : DEFAULT_CLASSES;

  return (
    <div className="test-predictions-view">
      {/* Header */}
      <div className="tp-header">
        <div className="tp-title-row">
          <h2 className="tp-title">Test Predictions</h2>
          <span className="phase-pill">DS2 Held-Out Evaluation</span>
        </div>
        <p className="tp-subtitle">
          Filter and browse individual saved beat predictions from the 45,673 held-out test beats across models and records.
        </p>
      </div>

      {/* 1. Filter Controls Card - Always Rendered & Usable even at zero matches */}
      <div className="filter-card">
        <div className="filter-grid">
          {/* Model Selector */}
          <div className="filter-group">
            <label htmlFor="model-select" className="filter-label">
              Model
            </label>
            <select
              id="model-select"
              className="filter-select"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              {DEFAULT_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* True Class Filter */}
          <div className="filter-group">
            <label htmlFor="class-select" className="filter-label">
              True Class
            </label>
            <select
              id="class-select"
              className="filter-select"
              value={trueClass}
              onChange={(e) => setTrueClass(e.target.value)}
            >
              <option value="">All Classes (N, S, V, F, Q)</option>
              {availableClasses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Record Filter */}
          <div className="filter-group">
            <label htmlFor="record-select" className="filter-label">
              Record ID
            </label>
            <select
              id="record-select"
              className="filter-select"
              value={record}
              onChange={(e) => setRecord(e.target.value)}
            >
              <option value="">All Records (20 DS2 Records)</option>
              {availableRecords.map((r) => (
                <option key={r} value={r}>
                  Record {r}
                </option>
              ))}
            </select>
          </div>

          {/* Outcome Filter */}
          <div className="filter-group">
            <label htmlFor="outcome-select" className="filter-label">
              Outcome
            </label>
            <select
              id="outcome-select"
              className="filter-select"
              value={outcomeFilter}
              onChange={(e) => {
                setOutcomeFilter(e.target.value as 'all' | 'correct' | 'incorrect');
                setPage(1);
              }}
            >
              <option value="all">All Outcomes</option>
              <option value="correct">Correct Predictions Only</option>
              <option value="incorrect">Misclassifications Only</option>
            </select>
          </div>

          {/* Sort By Field */}
          <div className="filter-group">
            <label htmlFor="sort-by-select" className="filter-label">
              Sort By
            </label>
            <select
              id="sort-by-select"
              className="filter-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="record">Record ID</option>
              <option value="beat_index">Beat Index</option>
              <option value="correct">Correctness</option>
            </select>
          </div>

          {/* Sort Order Direction */}
          <div className="filter-group">
            <label htmlFor="sort-order-select" className="filter-label">
              Order
            </label>
            <select
              id="sort-order-select"
              className="filter-select"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </div>

          {/* Reset Filters Button */}
          <button
            type="button"
            className="reset-filters-btn"
            onClick={handleResetFilters}
            title="Reset all filters to default"
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </div>

      {/* 2. Results Summary Bar */}
      <div className="results-summary-bar">
        <div className="summary-stat-badge">
          <span>Matching Beats:</span>
          <span className="summary-pill tabular-nums">
            {totalMatching.toLocaleString()} of 45,673
          </span>
          <span style={{ color: 'var(--color-text-muted)' }}>
            ({((totalMatching / 45673) * 100).toFixed(3)}%)
          </span>
        </div>

        {totalMatching > 0 && (
          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
            <span>
              Accuracy over {totalMatching.toLocaleString()} matching beats:{' '}
              <strong>{(data?.matching_accuracy_pct ?? 0).toFixed(2)}%</strong> (
              {(data?.matching_correct_count ?? 0).toLocaleString()} / {totalMatching.toLocaleString()})
            </span>
            {totalMatching > allRows.length && (
              <>
                <span style={{ color: 'var(--color-text-muted)' }}>·</span>
                <span className="display-cap-badge" style={{ fontStyle: 'italic', color: 'var(--color-text-muted)' }}>
                  Showing first {allRows.length.toLocaleString()} of {totalMatching.toLocaleString()}
                </span>
              </>
            )}
            <a
              href={`/api/phase2/predictions/export?model=${encodeURIComponent(model)}${trueClass ? `&true_class=${encodeURIComponent(trueClass)}` : ''}${record ? `&record=${encodeURIComponent(record)}` : ''}&sort_by=${sortBy}&sort_order=${sortOrder}`}
              download
              className="btn-download-csv"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.25rem 0.65rem',
                fontSize: 'var(--font-size-xs)',
                backgroundColor: 'var(--color-primary)',
                color: '#ffffff',
                borderRadius: 'var(--radius-sm)',
                textDecoration: 'none',
                fontWeight: 500,
                marginLeft: 'auto'
              }}
            >
              <Download size={13} />
              Download all matching rows (CSV)
            </a>
          </div>
        )}
      </div>

      {/* 3. Error Banner */}
      {error && (
        <div className="warning-alert-card" style={{ borderLeftColor: 'var(--color-error)' }}>
          <AlertTriangle className="warning-alert-icon" style={{ color: 'var(--color-error)' }} size={24} />
          <div className="warning-alert-content">
            <h4 className="warning-alert-title" style={{ color: 'var(--color-error)' }}>Error Fetching Predictions</h4>
            <p className="warning-alert-text">{error}</p>
          </div>
        </div>
      )}

      {/* 4. Loading State */}
      {loading && (
        <div className="loading-state" style={{ padding: 'var(--space-6)' }}>
          <Activity className="animate-spin" size={28} style={{ color: 'var(--color-primary)' }} />
          <p>Filtering Phase 2 DS2 predictions...</p>
        </div>
      )}

      {/* 5. Zero-Match State (Controls stay active, clear empty state) */}
      {!loading && !error && filteredRows.length === 0 && (
        <div className="zero-match-card" role="region" aria-label="No predictions matched">
          <FilterX className="zero-match-icon" size={44} />
          <h3 className="zero-match-title">No Matching Test Predictions Found</h3>
          <p className="zero-match-desc">
            {trueClass && record
              ? `No beats in Record ${record} match true class "${trueClass}".`
              : trueClass
              ? `No test beats match true class "${trueClass}".`
              : record
              ? `No test beats found for Record ${record}.`
              : 'No predictions match the active filter criteria.'}
          </p>
          <button type="button" className="clear-search-btn" onClick={handleResetFilters}>
            Clear Filters & View All
          </button>
        </div>
      )}

      {/* 6. Data Table & Pagination */}
      {!loading && !error && filteredRows.length > 0 && (
        <div className="predictions-table-card">
          <div className="table-responsive">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>Record</th>
                  <th>Beat Index</th>
                  <th>True Class</th>
                  <th>Predicted Class</th>
                  <th>Match Status</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRows.map((row) => (
                  <tr key={`${row.record}-${row.beat_index}`}>
                    <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {row.record}
                    </td>
                    <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                      {row.beat_index.toLocaleString()}
                    </td>
                    <td>
                      <span className={`class-pill class-pill-${row.true_class.toLowerCase()}`}>
                        {row.true_class}
                      </span>
                    </td>
                    <td>
                      <span className={`class-pill class-pill-${row.predicted_class.toLowerCase()}`}>
                        {row.predicted_class}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`match-badge ${row.correct ? 'match-correct' : 'match-incorrect'}`}
                      >
                        {row.correct ? <Check size={12} /> : <X size={12} />}
                        {row.correct ? 'Correct' : 'Incorrect'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="pagination-bar">
            <div>
              Showing{' '}
              <strong>
                {((currentPage - 1) * pageSize + 1).toLocaleString()} -{' '}
                {Math.min(currentPage * pageSize, filteredRows.length).toLocaleString()}
              </strong>{' '}
              of <strong>{filteredRows.length.toLocaleString()}</strong> displayed beats
            </div>

            <div className="pagination-nav">
              <label htmlFor="pagesize-select" style={{ fontSize: 'var(--font-size-xs)' }}>
                Page Size:
              </label>
              <select
                id="pagesize-select"
                className="filter-select"
                style={{ height: 28, fontSize: '0.75rem', padding: '0 4px' }}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>

              <button
                type="button"
                className="page-btn"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft size={14} />
                Prev
              </button>

              <span data-testid="page-indicator">
                Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
              </span>

              <button
                type="button"
                className="page-btn"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TestPredictionsView;
